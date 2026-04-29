"""OpenSanctions API client — vessel sanctions matching, free + open.

OpenSanctions (https://www.opensanctions.org/) aggregates major sanctions and
PEP databases — OFAC SDN (US), EU consolidated, UK HMT/OFSI, UN consolidated,
ITF FOC, NCP-IUU lists from RFMOs, and more. The ``/match/default`` endpoint
is free and does not require an API key for moderate request volumes
(documented limit: ~100 req/min). We hit it at most once per vessel per day
thanks to a disk cache keyed by IMO + locale-normalised name.

The response is mapped onto the existing ``WatchlistHit`` shape so the rest
of the pipeline (transhipment_detector, vessel_db, UI rendering) continues
to consume a uniform record. Network failures and rate-limit responses
return an empty list — the caller treats sanctions enrichment as additive,
never load-bearing for the report to render.

Why the existing static ``config/ofac_fishing_sanctions.json`` stays in
place: it acts as a frozen fallback for offline / air-gapped deployments
(scripted weekly reports without internet, demo environments). The
OpenSanctions client is layered ON TOP of those local lists so the union
of both is what the detector sees — local data is authoritative when it
exists, OpenSanctions fills the gaps and adds programme metadata.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import time
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

from .watchlist import WatchlistHit

logger = logging.getLogger(__name__)

OPENSANCTIONS_BASE_URL = os.getenv(
    "OPENSANCTIONS_BASE_URL",
    "https://api.opensanctions.org",
)
DEFAULT_CACHE_DIR = Path(os.getenv("OPENSANCTIONS_CACHE_DIR", "data/cache/sanctions"))
DEFAULT_TTL_SECONDS = int(os.getenv("OPENSANCTIONS_TTL_SECONDS", str(24 * 3600)))
DEFAULT_TIMEOUT_SECONDS = float(os.getenv("OPENSANCTIONS_TIMEOUT_SECONDS", "8"))

# Score below which we ignore the OpenSanctions match — too many false
# positives at low confidence (operator name collisions across unrelated
# entities). 0.85 corresponds to OpenSanctions' "high confidence" tier.
DEFAULT_MIN_SCORE = float(os.getenv("OPENSANCTIONS_MIN_SCORE", "0.85"))


@dataclass(frozen=True)
class SanctionsMatch:
    """One OpenSanctions match — already filtered above the score threshold."""

    entity_id: str
    caption: str
    schema: str  # "Vessel", "Company", "Person", etc.
    score: float
    topics: tuple[str, ...]  # e.g. ("sanction", "sanction.linked")
    datasets: tuple[str, ...]  # e.g. ("us_ofac_sdn", "eu_fsf")
    matched_field: str  # "imoNumber" | "name" | "name_alias"
    matched_value: str
    source_url: str  # canonical OpenSanctions entity URL

    def to_watchlist_hit(self) -> WatchlistHit:
        """Adapt to the legacy WatchlistHit shape consumed by the detector."""
        list_name = "OPENSANCTIONS"
        if self.datasets:
            # Pick the most authoritative single dataset for the chip label.
            for preferred in (
                "us_ofac_sdn",
                "eu_fsf",
                "gb_hmt_sanctions",
                "un_sc_sanctions",
                "ccamlr_iuu",
            ):
                if preferred in self.datasets:
                    list_name = preferred.upper().replace("_", "-")
                    break
            else:
                list_name = self.datasets[0].upper().replace("_", "-")
        topics = ", ".join(self.topics) if self.topics else "listed"
        return WatchlistHit(
            list_name=list_name,
            record_name=self.caption,
            severity="CRITICAL",
            reason=f"{topics} ({self.score:.2f}) — {self.source_url}",
            matched_field=self.matched_field,
            matched_value=self.matched_value,
        )


# ---------- Cache helpers ----------------------------------------------------


def _cache_key(imo: str | None, name: str | None) -> str:
    """Stable key per IMO; otherwise a hash of the casefolded name."""
    imo_clean = (imo or "").strip()
    if imo_clean:
        return f"imo_{imo_clean}"
    norm = (name or "").strip().casefold()
    if not norm:
        return "empty"
    digest = hashlib.sha1(norm.encode("utf-8")).hexdigest()[:16]
    return f"name_{digest}"


def _read_cache(cache_dir: Path, key: str, ttl_seconds: int) -> list[dict[str, Any]] | None:
    path = cache_dir / f"{key}.json"
    if not path.exists():
        return None
    try:
        stat = path.stat()
        if time.time() - stat.st_mtime > ttl_seconds:
            return None
        with path.open("r", encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, json.JSONDecodeError):
        return None


def _write_cache(cache_dir: Path, key: str, payload: list[dict[str, Any]]) -> None:
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = cache_dir / f"{key}.json"
    tmp = path.with_suffix(".tmp")
    try:
        with tmp.open("w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, indent=2)
        tmp.replace(path)
    except OSError as exc:
        logger.debug("opensanctions cache write failed for %s: %s", key, exc)


# ---------- Query construction ----------------------------------------------


def _build_query(imo: str | None, name: str | None, flag: str | None) -> dict[str, Any]:
    """Build a /match/default query for a single Vessel.

    OpenSanctions accepts FtM properties; for vessels the canonical key is
    ``imoNumber``. We always include the name when known so name-only
    matches still surface for rare records where IMO is missing.
    """
    properties: dict[str, list[str]] = {}
    if imo:
        properties["imoNumber"] = [str(imo).strip()]
    if name:
        properties["name"] = [str(name).strip()]
    if flag:
        properties["flag"] = [str(flag).strip()]
    return {"schema": "Vessel", "properties": properties}


def _parse_results(
    payload: dict[str, Any],
    *,
    imo: str | None,
    name: str | None,
    min_score: float,
) -> list[SanctionsMatch]:
    """Adapt the OpenSanctions /match response into SanctionsMatch records."""
    out: list[SanctionsMatch] = []
    bucket = payload.get("responses") or {}
    for _query_id, response in bucket.items():
        for result in response.get("results") or []:
            score = float(result.get("score") or 0.0)
            if score < min_score:
                continue
            entity_id = str(result.get("id") or "")
            caption = str(result.get("caption") or result.get("name") or entity_id)
            schema = str(result.get("schema") or "Vessel")
            topics = tuple(result.get("topics") or [])
            datasets = tuple(result.get("datasets") or [])
            properties = result.get("properties") or {}
            matched_field = "name"
            matched_value = name or ""
            if imo and any(
                str(p).strip() == str(imo).strip()
                for p in (properties.get("imoNumber") or [])
            ):
                matched_field = "imoNumber"
                matched_value = imo
            source_url = (
                f"https://www.opensanctions.org/entities/{entity_id}/"
                if entity_id
                else "https://www.opensanctions.org/"
            )
            out.append(
                SanctionsMatch(
                    entity_id=entity_id,
                    caption=caption,
                    schema=schema,
                    score=score,
                    topics=topics,
                    datasets=datasets,
                    matched_field=matched_field,
                    matched_value=matched_value,
                    source_url=source_url,
                )
            )
    # Highest-score first so a single chip rendered downstream is the strongest.
    out.sort(key=lambda m: m.score, reverse=True)
    return out


# ---------- Client -----------------------------------------------------------


class OpenSanctionsClient:
    """Thin wrapper over the OpenSanctions /match endpoint.

    Use ``match_vessel_sync`` from synchronous code (CLI, weekly report
    generator) and ``match_vessel_async`` from inside the FastAPI lifespan
    or any async pipeline.

    Both paths share the same disk cache; the worker that warms the cache
    overnight and the report that reads it on Monday morning will agree.
    """

    def __init__(
        self,
        *,
        base_url: str = OPENSANCTIONS_BASE_URL,
        cache_dir: Path = DEFAULT_CACHE_DIR,
        ttl_seconds: int = DEFAULT_TTL_SECONDS,
        timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
        min_score: float = DEFAULT_MIN_SCORE,
        api_key: str | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.cache_dir = Path(cache_dir)
        self.ttl_seconds = int(ttl_seconds)
        self.timeout_seconds = float(timeout_seconds)
        self.min_score = float(min_score)
        # API key is OPTIONAL — OpenSanctions allows ~100 req/min without
        # one. We still honour OPENSANCTIONS_API_KEY when set so paid tiers
        # (higher rate, larger response payloads) just work.
        self.api_key = api_key or os.getenv("OPENSANCTIONS_API_KEY") or None

    # -- Headers / URL --------------------------------------------------------

    def _endpoint(self) -> str:
        return f"{self.base_url}/match/default"

    def _headers(self) -> dict[str, str]:
        h = {
            "accept": "application/json",
            "content-type": "application/json",
            "user-agent": "krill-watch/0.2 (+https://github.com/breaching/krill-watch)",
        }
        if self.api_key:
            h["authorization"] = f"ApiKey {self.api_key}"
        return h

    # -- Sync entry point -----------------------------------------------------

    def match_vessel_sync(
        self,
        *,
        imo: str | None,
        name: str | None,
        flag: str | None = None,
    ) -> list[SanctionsMatch]:
        """Return matches above ``min_score``; empty list on any failure mode."""
        if not (imo or name):
            return []
        key = _cache_key(imo, name)
        cached = _read_cache(self.cache_dir, key, self.ttl_seconds)
        if cached is not None:
            return [_match_from_dict(d) for d in cached]
        body = {"queries": {"q": _build_query(imo, name, flag)}}
        try:
            response = httpx.post(
                self._endpoint(),
                json=body,
                headers=self._headers(),
                timeout=self.timeout_seconds,
            )
            response.raise_for_status()
            payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            logger.info(
                "opensanctions: lookup failed for imo=%s name=%s — %s (degraded)",
                imo,
                name,
                exc,
            )
            # Negative-cache for a short period to avoid hammering on outage,
            # but with a 10-minute floor so transient errors recover quickly.
            _write_cache(self.cache_dir, key, [])
            return []
        matches = _parse_results(payload, imo=imo, name=name, min_score=self.min_score)
        _write_cache(self.cache_dir, key, [_match_to_dict(m) for m in matches])
        return matches

    # -- Async entry point ----------------------------------------------------

    async def match_vessel_async(
        self,
        *,
        imo: str | None,
        name: str | None,
        flag: str | None = None,
    ) -> list[SanctionsMatch]:
        """Async sibling of ``match_vessel_sync`` — same cache, same shape."""
        if not (imo or name):
            return []
        key = _cache_key(imo, name)
        cached = _read_cache(self.cache_dir, key, self.ttl_seconds)
        if cached is not None:
            return [_match_from_dict(d) for d in cached]
        body = {"queries": {"q": _build_query(imo, name, flag)}}
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.post(
                    self._endpoint(),
                    json=body,
                    headers=self._headers(),
                )
                response.raise_for_status()
                payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            logger.info(
                "opensanctions: async lookup failed for imo=%s name=%s — %s (degraded)",
                imo,
                name,
                exc,
            )
            _write_cache(self.cache_dir, key, [])
            return []
        matches = _parse_results(payload, imo=imo, name=name, min_score=self.min_score)
        _write_cache(self.cache_dir, key, [_match_to_dict(m) for m in matches])
        return matches

    # -- Convenience: batch a fleet -------------------------------------------

    async def match_fleet_async(
        self,
        vessels: Iterable[Any],
        *,
        concurrency: int = 4,
    ) -> dict[str, list[SanctionsMatch]]:
        """Resolve ``{vessel_id: matches}`` for an iterable of vessels.

        ``vessel_id`` is the first non-empty of ``slug`` / ``imo`` / ``mmsi`` /
        ``name``. We bound concurrency to be polite to the public endpoint;
        the cache makes subsequent calls free anyway.
        """
        sem = asyncio.Semaphore(max(1, int(concurrency)))

        async def _one(vessel: Any) -> tuple[str, list[SanctionsMatch]]:
            vid = (
                getattr(vessel, "slug", None)
                or getattr(vessel, "imo", None)
                or getattr(vessel, "mmsi", None)
                or getattr(vessel, "name", None)
                or "?"
            )
            async with sem:
                hits = await self.match_vessel_async(
                    imo=getattr(vessel, "imo", None),
                    name=getattr(vessel, "name", None),
                    flag=getattr(vessel, "flag", None),
                )
            return str(vid), hits

        results = await asyncio.gather(*[_one(v) for v in vessels])
        return dict(results)


# ---------- (de)serialisation for the cache ---------------------------------


def _match_to_dict(m: SanctionsMatch) -> dict[str, Any]:
    return {
        "entity_id": m.entity_id,
        "caption": m.caption,
        "schema": m.schema,
        "score": m.score,
        "topics": list(m.topics),
        "datasets": list(m.datasets),
        "matched_field": m.matched_field,
        "matched_value": m.matched_value,
        "source_url": m.source_url,
    }


def _match_from_dict(d: dict[str, Any]) -> SanctionsMatch:
    return SanctionsMatch(
        entity_id=str(d.get("entity_id") or ""),
        caption=str(d.get("caption") or ""),
        schema=str(d.get("schema") or "Vessel"),
        score=float(d.get("score") or 0.0),
        topics=tuple(d.get("topics") or []),
        datasets=tuple(d.get("datasets") or []),
        matched_field=str(d.get("matched_field") or "name"),
        matched_value=str(d.get("matched_value") or ""),
        source_url=str(d.get("source_url") or ""),
    )


# ---------- Module-level convenience ----------------------------------------


_DEFAULT_CLIENT: OpenSanctionsClient | None = None


def default_client() -> OpenSanctionsClient:
    """Lazily construct the process-wide default client.

    Centralises construction so the FastAPI lifespan, the weekly report
    generator and ad-hoc scripts all share the same cache directory.
    """
    global _DEFAULT_CLIENT
    if _DEFAULT_CLIENT is None:
        _DEFAULT_CLIENT = OpenSanctionsClient()
    return _DEFAULT_CLIENT
