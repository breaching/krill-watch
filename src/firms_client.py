"""NASA FIRMS thermal anomaly lookup — free, open, MAP_KEY required.

NASA's Fire Information for Management System (FIRMS) publishes
near-real-time hot-spot detections from VIIRS instruments (Suomi-NPP and
NOAA-20). For maritime IUU monitoring the relevant subset is rows where
the product flags an *offshore* detection (``type == 3``): a thermal
anomaly over open water that almost always corresponds to a vessel
operating powerful work-deck lights — typically a fishing trawler at
night.

Why we use it for the krill fleet
---------------------------------

The AIS terrestrial network is sparse south of 50°S — vessels routinely
"go dark" in CCAMLR waters. NASA FIRMS gives us an *independent* source
of activity:

* daily revisit per satellite, ~5–10 min latency from the descending
  pass to the public API
* covers the polar regions exactly when AIS does not
* useless during austral midsummer (no darkness south of 60°S) — the
  product is published anyway, just always empty for our bbox during
  Dec–Feb. Caller gets a coherent zero, no special-casing needed.

The CSV endpoint is the only one without an OAuth flow, just a free
``MAP_KEY`` (registration takes ~30 s). We retrieve a 7-day rolling
window for the CCAMLR-48 area and cache the response on disk for 30
minutes — well below the satellite revisit cadence so a fresh pass is
visible quickly, but sparing the upstream API on every dashboard reload.
"""
from __future__ import annotations

import csv
import io
import logging
import os
import time
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

logger = logging.getLogger(__name__)

# CSV endpoint shape:
#   /api/area/csv/{MAP_KEY}/{SOURCE}/{AREA}/{DAY_RANGE}[/{DATE}]
# AREA = "west,south,east,north" (lat/lon in degrees, signed)
# DAY_RANGE = 1..10 (rolling, anchored on DATE or "today" if omitted)
FIRMS_BASE = os.getenv("FIRMS_BASE", "https://firms.modaps.eosdis.nasa.gov/api/area/csv")
DEFAULT_SOURCE = os.getenv("FIRMS_SOURCE", "VIIRS_NOAA20_NRT")

# CCAMLR-48 only, deliberately south of -54° so Tierra del Fuego /
# Patagonia agricultural burns and South Georgia onshore detections do
# not pollute the layer. The northern fringe of South Georgia (~ -54°)
# is right on this line — we lose the upper few km of the island, but
# that's acceptable: krill trawlers fish to the south of it anyway.
# west,south,east,north
CCAMLR_BBOX = os.getenv("FIRMS_BBOX", "-70,-78,-20,-54")

# FIRMS area-CSV API hard-caps at 5 days for the rolling window.
DEFAULT_DAY_RANGE = int(os.getenv("FIRMS_DAY_RANGE", "5"))
MAX_DAY_RANGE = 5
DEFAULT_CACHE_DIR = Path(os.getenv("FIRMS_CACHE_DIR", "data/cache/firms"))
DEFAULT_TTL_SECONDS = int(os.getenv("FIRMS_TTL_SECONDS", "1800"))  # 30 min
DEFAULT_TIMEOUT_SECONDS = float(os.getenv("FIRMS_TIMEOUT_SECONDS", "12"))

USER_AGENT = (
    "krill-watch/0.2 (+https://github.com/breaching/krill-watch; "
    "OSINT pipeline for the Captain Paul Watson Foundation)"
)


@dataclass
class FirmsDetection:
    """One thermal hot-spot row from FIRMS."""

    lat: float
    lon: float
    acq_iso: str  # ISO 8601 UTC, e.g. "2026-04-29T05:42:00Z"
    confidence: str  # "n"|"l" (nominal/low) for VIIRS NRT
    bright_ti4: float | None  # K
    frp: float | None  # Fire Radiative Power, MW
    daynight: str  # "D" | "N"
    detection_type: int  # 0=veg, 1=volcano, 2=other static, 3=offshore
    satellite: str
    instrument: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "lat": self.lat,
            "lon": self.lon,
            "ts": self.acq_iso,
            "confidence": self.confidence,
            "bright_ti4": self.bright_ti4,
            "frp": self.frp,
            "daynight": self.daynight,
            "type": self.detection_type,
            "satellite": self.satellite,
            "instrument": self.instrument,
        }


# ---------- Cache helpers ----------------------------------------------------


def _cache_key(source: str, bbox: str, day_range: int) -> str:
    return f"{source.lower()}_{bbox.replace(',', '_')}_{day_range}d"


def _read_cache(cache_dir: Path, key: str, ttl_seconds: int) -> str | None:
    path = cache_dir / f"{key}.csv"
    if not path.exists():
        return None
    try:
        if time.time() - path.stat().st_mtime > ttl_seconds:
            return None
        with path.open("r", encoding="utf-8") as fh:
            return fh.read()
    except OSError:
        return None


def _write_cache(cache_dir: Path, key: str, body: str) -> None:
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = cache_dir / f"{key}.csv"
    tmp = path.with_suffix(".tmp")
    try:
        with tmp.open("w", encoding="utf-8") as fh:
            fh.write(body)
        tmp.replace(path)
    except OSError as exc:
        logger.debug("firms cache write failed for %s: %s", key, exc)


# ---------- CSV parsing ------------------------------------------------------


def _parse_csv(body: str) -> list[FirmsDetection]:
    """Parse the FIRMS CSV body into typed rows.

    FIRMS occasionally reorders or renames columns between SOURCE products
    (e.g. MODIS uses ``brightness`` while VIIRS uses ``bright_ti4``); the
    ones we care about are stable, so we read by header name and tolerate
    missing optionals.
    """
    out: list[FirmsDetection] = []
    if not body or not body.strip():
        return out
    reader = csv.DictReader(io.StringIO(body))
    for row in reader:
        try:
            lat = float(row["latitude"])
            lon = float(row["longitude"])
        except (KeyError, ValueError, TypeError):
            continue
        # acq_date = "YYYY-MM-DD", acq_time = "HHMM" (UTC). FIRMS does not
        # supply a timezone — by spec these timestamps are UTC.
        acq_date = (row.get("acq_date") or "").strip()
        acq_time = (row.get("acq_time") or "").strip().zfill(4)
        if len(acq_date) == 10 and len(acq_time) == 4:
            acq_iso = f"{acq_date}T{acq_time[:2]}:{acq_time[2:]}:00Z"
        else:
            acq_iso = acq_date or ""
        try:
            detection_type = int(row.get("type") or 0)
        except (TypeError, ValueError):
            detection_type = 0
        bright = row.get("bright_ti4") or row.get("brightness")
        try:
            bright_f = float(bright) if bright not in (None, "") else None
        except ValueError:
            bright_f = None
        frp = row.get("frp")
        try:
            frp_f = float(frp) if frp not in (None, "") else None
        except ValueError:
            frp_f = None
        out.append(
            FirmsDetection(
                lat=lat,
                lon=lon,
                acq_iso=acq_iso,
                confidence=(row.get("confidence") or "").strip().lower(),
                bright_ti4=bright_f,
                frp=frp_f,
                daynight=(row.get("daynight") or "").strip().upper() or "?",
                detection_type=detection_type,
                satellite=(row.get("satellite") or "").strip(),
                instrument=(row.get("instrument") or "").strip(),
            )
        )
    return out


# ---------- Client -----------------------------------------------------------


class FirmsClient:
    """Fetch + cache NASA FIRMS hot-spot detections for the krill bbox.

    All entry points return ``[]`` on failure so the dashboard layer can
    render a clean empty state — never an exception bubbling to the API.
    """

    def __init__(
        self,
        *,
        map_key: str | None = None,
        cache_dir: Path = DEFAULT_CACHE_DIR,
        ttl_seconds: int = DEFAULT_TTL_SECONDS,
        timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
        user_agent: str = USER_AGENT,
    ) -> None:
        self.map_key = (map_key or os.getenv("FIRMS_MAP_KEY") or "").strip()
        self.cache_dir = Path(cache_dir)
        self.ttl_seconds = int(ttl_seconds)
        self.timeout_seconds = float(timeout_seconds)
        self.user_agent = user_agent

    @property
    def configured(self) -> bool:
        return bool(self.map_key)

    def _headers(self) -> dict[str, str]:
        return {"user-agent": self.user_agent, "accept": "text/csv"}

    def _url(self, source: str, bbox: str, day_range: int) -> str:
        return f"{FIRMS_BASE}/{self.map_key}/{source}/{bbox}/{day_range}"

    async def fetch_async(
        self,
        *,
        source: str = DEFAULT_SOURCE,
        bbox: str = CCAMLR_BBOX,
        day_range: int = DEFAULT_DAY_RANGE,
        offshore_only: bool = True,
    ) -> list[FirmsDetection]:
        """Fetch a rolling window of hot-spots for the given bbox.

        VIIRS NRT (the source we use) does NOT include FIRMS' ``type``
        column, so the offshore classification falls back to the bbox
        itself: we restrict to south of -54° latitude to keep Patagonian
        agricultural burns out of the result. ``offshore_only`` is kept
        as a kwarg for forward-compatibility with MODIS sources that DO
        return ``type``.
        """
        if not self.configured:
            logger.info("firms: FIRMS_MAP_KEY missing — returning []")
            return []
        day_range = max(1, min(int(day_range), MAX_DAY_RANGE))
        key = _cache_key(source, bbox, day_range)
        cached = _read_cache(self.cache_dir, key, self.ttl_seconds)
        if cached is not None:
            return self._filter(_parse_csv(cached), offshore_only=offshore_only)
        try:
            async with httpx.AsyncClient(
                timeout=self.timeout_seconds, headers=self._headers()
            ) as client:
                resp = await client.get(self._url(source, bbox, day_range))
                resp.raise_for_status()
                body = resp.text
        except httpx.HTTPError as exc:
            logger.info("firms: fetch failed (%s) — degrading to []", exc)
            return []
        # FIRMS responds with 200 + a plaintext error body when the map
        # key is invalid or quota is exceeded. Detect by the first line
        # not starting with the expected CSV header.
        first_line = (body.split("\n", 1)[0] if body else "").lower()
        if "latitude" not in first_line:
            logger.info("firms: non-CSV response — degrading. first line: %r", first_line[:120])
            return []
        _write_cache(self.cache_dir, key, body)
        return self._filter(_parse_csv(body), offshore_only=offshore_only)

    @staticmethod
    def _filter(
        rows: Iterable[FirmsDetection], *, offshore_only: bool
    ) -> list[FirmsDetection]:
        all_rows = list(rows)
        if not offshore_only:
            return all_rows
        # MODIS rows carry the ``type`` flag — keep only true offshore
        # detections. VIIRS NRT rows always come through with type=0
        # (default) because the column is missing; we accept them all
        # since the bbox already restricts to open water south of -54°.
        keep: list[FirmsDetection] = []
        for r in all_rows:
            if r.detection_type == 0 or r.detection_type == 3:
                keep.append(r)
        return keep


def default_client() -> FirmsClient:
    return FirmsClient()


__all__ = [
    "FirmsClient",
    "FirmsDetection",
    "default_client",
    "CCAMLR_BBOX",
]
