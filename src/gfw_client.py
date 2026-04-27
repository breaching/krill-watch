"""Async client for the Global Fishing Watch (GFW) v3 API.

Documentation: https://globalfishingwatch.org/our-apis/documentation

Implements the endpoints krill-watch needs:
    - vessel search by IMO / MMSI
    - AIS gap events
    - fishing events
    - encounters (possible transshipments)
    - loitering events

All responses are cached as JSON under ``data/cache/`` keyed by a stable hash of
the request parameters. If the GFW API key is missing, the client transparently
falls back to cached data with a warning — useful for offline demo / dev.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
from tenacity import (
    AsyncRetrying,
    retry_if_exception,
    stop_after_attempt,
    wait_exponential,
)

logger = logging.getLogger(__name__)

GFW_BASE_URL = "https://gateway.api.globalfishingwatch.org/v3"

# Hard ceiling for cache-only mode: refuse to serve responses older than this,
# even when no API key is configured. Without this, a fresh deploy without a
# key would happily return year-old snapshots forever and look authoritative.
CACHE_ONLY_MAX_AGE = timedelta(
    days=int(os.getenv("GFW_CACHE_ONLY_MAX_AGE_DAYS", "7"))
)

# Public datasets used by krill-watch
DATASET_GAPS = "public-global-gaps-events:latest"
DATASET_FISHING = "public-global-fishing-events:latest"
DATASET_ENCOUNTERS = "public-global-encounters-events:latest"
DATASET_LOITERING = "public-global-loitering-events:latest"
DATASET_VESSEL_SEARCH = "public-global-vessel-identity:latest"


class GFWAuthError(RuntimeError):
    """Raised when the GFW API key is missing and no cache fallback is available."""


class GFWClient:
    """Async wrapper around the GFW REST API with on-disk caching.

    Args:
        api_key: GFW bearer token. If ``None``, reads ``GFW_API_KEY`` from env.
            When the key is absent, the client operates in cache-only mode.
        cache_dir: Directory for cached JSON responses.
        cache_ttl_seconds: How long cached entries are considered fresh.
        timeout: HTTP timeout per request.
    """

    def __init__(
        self,
        api_key: str | None = None,
        cache_dir: str | Path = "data/cache",
        cache_ttl_seconds: int = 21600,
        timeout: float = 30.0,
    ) -> None:
        self.api_key = api_key or os.getenv("GFW_API_KEY")
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.cache_ttl = timedelta(seconds=cache_ttl_seconds)
        self.timeout = timeout
        self._client: httpx.AsyncClient | None = None

        if not self.api_key:
            logger.warning(
                "GFW_API_KEY missing — running in cache-only mode. "
                "Set the key in .env to fetch fresh data."
            )

    # ------------------------------------------------------------------ context
    async def __aenter__(self) -> GFWClient:
        if self.api_key:
            self._client = httpx.AsyncClient(
                base_url=GFW_BASE_URL,
                headers={"Authorization": f"Bearer {self.api_key}"},
                timeout=self.timeout,
            )
        return self

    async def __aexit__(self, *_: Any) -> None:
        if self._client is not None:
            await self._client.aclose()

    # ------------------------------------------------------------------ caching
    def _cache_key(self, endpoint: str, params: dict[str, Any]) -> Path:
        """Stable filename keyed by endpoint + params."""
        payload = json.dumps({"endpoint": endpoint, "params": params}, sort_keys=True)
        digest = hashlib.sha1(payload.encode()).hexdigest()[:16]
        safe = endpoint.strip("/").replace("/", "_")
        return self.cache_dir / f"{safe}_{digest}.json"

    def _read_cache(self, key: Path) -> dict[str, Any] | None:
        if not key.exists():
            return None
        with key.open("r", encoding="utf-8") as fh:
            blob = json.load(fh)
        cached_at = datetime.fromisoformat(blob["_cached_at"])
        age = datetime.now(UTC) - cached_at
        if self.api_key:
            # Online mode: stale entries get refetched.
            if age > self.cache_ttl:
                return None
        else:
            # Offline / cache-only mode: refuse to serve content older than the
            # hard ceiling so we never present stale data as live evidence.
            if age > CACHE_ONLY_MAX_AGE:
                logger.warning(
                    "cache-only entry %s is %s old (>%s) — refusing to serve",
                    key.name, age, CACHE_ONLY_MAX_AGE,
                )
                return None
        return blob["data"]

    def _write_cache(self, key: Path, data: dict[str, Any]) -> None:
        blob = {
            "_cached_at": datetime.now(UTC).isoformat(),
            "data": data,
        }
        with key.open("w", encoding="utf-8") as fh:
            json.dump(blob, fh, ensure_ascii=False, indent=2)

    # ------------------------------------------------------------------ request
    async def _get(self, endpoint: str, params: dict[str, Any]) -> dict[str, Any]:
        """GET with cache + retry. Returns the JSON body."""
        key = self._cache_key(endpoint, params)

        cached = self._read_cache(key)
        if cached is not None:
            logger.debug("cache hit  %s %s", endpoint, params)
            return cached

        if self._client is None:
            raise GFWAuthError(
                f"No API key and no cached response for {endpoint} {params}. "
                "Set GFW_API_KEY in .env."
            )

        def _retriable(exc: BaseException) -> bool:
            """Only retry on transient network/server errors, not on 4xx client errors."""
            if isinstance(exc, httpx.TimeoutException):
                return True
            if isinstance(exc, httpx.HTTPStatusError):
                code = exc.response.status_code
                return code == 429 or 500 <= code < 600
            return False

        async for attempt in AsyncRetrying(
            stop=stop_after_attempt(4),
            wait=wait_exponential(multiplier=1, min=1, max=20),
            retry=retry_if_exception(_retriable),
            reraise=True,
        ):
            with attempt:
                resp = await self._client.get(endpoint, params=params)
                if resp.status_code >= 400:
                    body_preview = resp.text[:500].replace("\n", " ")
                    logger.warning(
                        "GFW %s -> %s | params=%s | body=%s",
                        endpoint, resp.status_code, params, body_preview,
                    )
                resp.raise_for_status()
                data = resp.json()

        self._write_cache(key, data)
        return data

    # ------------------------------------------------------------------ methods
    async def search_vessel(
        self, imo: str | None = None, mmsi: str | None = None
    ) -> dict[str, Any]:
        """Search the vessel-identity dataset by IMO or MMSI.

        Returns the raw GFW response (entries under ``entries``).
        """
        if not (imo or mmsi):
            raise ValueError("search_vessel requires imo or mmsi")
        query = imo or mmsi
        params = {
            "datasets[0]": DATASET_VESSEL_SEARCH,
            "query": query,
            "limit": 5,
        }
        return await self._get("/vessels/search", params)

    async def get_events(
        self,
        dataset: str,
        vessel_id: str,
        start: datetime,
        end: datetime,
        limit: int = 1000,
        offset: int = 0,
    ) -> list[dict[str, Any]]:
        """Generic events fetch (gaps / fishing / encounters / loitering).

        Args:
            dataset: One of the ``DATASET_*`` constants in this module.
            vessel_id: GFW internal vessel id (returned by ``search_vessel``).
            start, end: UTC datetimes; converted to ISO-8601 ``Z`` strings.
            limit: max events per page.
            offset: pagination offset (GFW requires this whenever ``limit`` is set).
        """
        params = {
            "datasets[0]": dataset,
            "vessels[0]": vessel_id,
            "start-date": start.strftime("%Y-%m-%d"),
            "end-date": end.strftime("%Y-%m-%d"),
            "limit": limit,
            "offset": offset,
        }
        body = await self._get("/events", params)
        return body.get("entries", []) if isinstance(body, dict) else []

    async def get_ais_gaps(
        self, vessel_id: str, start: datetime, end: datetime
    ) -> list[dict[str, Any]]:
        """AIS-off events for a vessel."""
        return await self.get_events(DATASET_GAPS, vessel_id, start, end)

    async def get_fishing_events(
        self, vessel_id: str, start: datetime, end: datetime
    ) -> list[dict[str, Any]]:
        """Detected fishing events for a vessel."""
        return await self.get_events(DATASET_FISHING, vessel_id, start, end)

    async def get_encounters(
        self, vessel_id: str, start: datetime, end: datetime
    ) -> list[dict[str, Any]]:
        """At-sea encounters (possible transshipments)."""
        return await self.get_events(DATASET_ENCOUNTERS, vessel_id, start, end)

    async def get_loitering(
        self, vessel_id: str, start: datetime, end: datetime
    ) -> list[dict[str, Any]]:
        """Loitering behaviour for a vessel."""
        return await self.get_events(DATASET_LOITERING, vessel_id, start, end)


def cache_status(cache_dir: str | Path = "data/cache") -> dict[str, Any]:
    """Inspect the on-disk GFW cache without opening a client.

    Returns a freshness report suitable for ``/api/health``:
        * ``has_api_key`` — whether ``GFW_API_KEY`` is set in env
        * ``cache_only_mode`` — True iff we are operating without a key
        * ``entries`` — number of cached responses
        * ``oldest_age_seconds`` / ``newest_age_seconds`` — None if empty
        * ``stale_entries`` — count of entries past ``CACHE_ONLY_MAX_AGE``
        * ``ceiling_seconds`` — the hard ceiling enforced offline
    """
    p = Path(cache_dir)
    has_key = bool(os.getenv("GFW_API_KEY"))
    if not p.exists():
        return {
            "has_api_key": has_key,
            "cache_only_mode": not has_key,
            "entries": 0,
            "oldest_age_seconds": None,
            "newest_age_seconds": None,
            "stale_entries": 0,
            "ceiling_seconds": int(CACHE_ONLY_MAX_AGE.total_seconds()),
        }

    now = datetime.now(UTC)
    ages: list[float] = []
    stale = 0
    for path in p.glob("*.json"):
        try:
            with path.open("r", encoding="utf-8") as fh:
                blob = json.load(fh)
            cached_at = datetime.fromisoformat(blob["_cached_at"])
        except (OSError, ValueError, KeyError):
            continue
        age = (now - cached_at).total_seconds()
        ages.append(age)
        if age > CACHE_ONLY_MAX_AGE.total_seconds():
            stale += 1

    return {
        "has_api_key": has_key,
        "cache_only_mode": not has_key,
        "entries": len(ages),
        "oldest_age_seconds": int(max(ages)) if ages else None,
        "newest_age_seconds": int(min(ages)) if ages else None,
        "stale_entries": stale,
        "ceiling_seconds": int(CACHE_ONLY_MAX_AGE.total_seconds()),
    }
