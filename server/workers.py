"""Background workers — AIS stream subscriber and periodic GFW profile refresher.

Both are designed to be best-effort: missing API keys, transient failures, or
upstream outages are logged and the worker keeps running. None of them ever
block an HTTP request.
"""
from __future__ import annotations

import asyncio
import json
import json as _json
import logging
import os
from collections.abc import Iterable
from datetime import UTC, datetime
from pathlib import Path as _Path
from typing import Any

import websockets

from src.gfw_client import GFWClient
from src.notifier import send_live_alert
from src.osint_profiler import build_all_profiles
from src.severity import SeverityEngine
from src.vessel_db import Fleet, Vessel

from .bus import EventBus
from .services.incident_emitter import IncidentPayload, emit_incident
from .store import Store
from .zones import ZoneIndex, Zone

logger = logging.getLogger(__name__)

AISSTREAM_URL = "wss://stream.aisstream.io/v0/stream"
SOUTHERN_OCEAN_BBOX = [[-78.0, -90.0], [-45.0, -20.0]]


def _slug(name: str) -> str:
    return name.lower().replace(" ", "_")


# ---------------------------------------------------------------------------
# AIS stream
# ---------------------------------------------------------------------------


def _coerce_ts(raw: Any) -> datetime:
    """Parse an AISStream ``time_utc`` (e.g. ``2026-04-27 12:34:56.789 +0000 UTC``)."""
    if isinstance(raw, datetime):
        return raw
    if not raw:
        return datetime.now(UTC)
    s = str(raw).replace(" UTC", "").replace(" +0000", "+00:00").replace("Z", "+00:00")
    try:
        return datetime.fromisoformat(s)
    except ValueError:
        return datetime.now(UTC)


async def _notify_safe(event_payload: dict[str, Any]) -> None:
    """Best-effort wrapper around the live notifier — never raises."""
    try:
        await send_live_alert(event_payload)
    except Exception:  # noqa: BLE001
        logger.exception("notifier failed for %s", event_payload.get("vessel_slug"))


# Severities that warrant a public /incident/<slug> page (P3-T07).
# CPWF (friendly) and NORMAL/UNKNOWN are intentionally excluded.
_INCIDENT_SEVERITIES = {"CRITICAL", "SUSPICIOUS", "WATCH"}
# Categories of zones whose entry deserves an incident page. Fishery
# subareas (ccamlr 48.x) are noisy by design — krill vessels live in
# them — so we only emit for protected/sensitive geometries.
#
# Maritime-zones extension (sprint 2 of free-open-API push): GMR /
# IWC sanctuary breaches are CRITICAL and the EEZ entries are
# SUSPICIOUS — both warrant a shareable incident page so a journalist
# investigating Galápagos / West Africa / whaling has a citable URL.
_INCIDENT_ZONE_CATEGORIES = {
    "mpa",
    "buffer_zone",
    "penguin_buffer",
    "mpa_galapagos",
    "iwc_sanctuary",
    "eez_west_africa",
}


async def _emit_incident_safe(
    store: Store,
    payload: IncidentPayload,
) -> None:
    """Best-effort incident emission — same pattern as `_notify_safe`.

    Always logs, never raises, never blocks the calling worker. The
    revalidate webhook is itself non-fatal: if Next.js is unreachable
    the row still lands in DuckDB and the next request will pick it up.
    """
    try:
        await emit_incident(store, payload)
    except Exception:  # noqa: BLE001
        logger.exception(
            "incident emit failed for %s/%s", payload.vessel_slug, payload.event_type
        )


def _seed_status(fleet: Fleet, store: Store, zones: ZoneIndex) -> None:
    """Ensure every fleet vessel has at least an empty status row.

    Lets the API return a deterministic roster the moment the service starts,
    even before the first AIS message lands.
    """
    for v in fleet.vessels:
        slug = _slug(v.name)
        if store.get_status(slug):
            continue
        store.upsert_status(
            vessel_slug=slug,
            vessel_name=v.name,
            mmsi=v.mmsi,
            imo=v.imo,
            flag=v.flag,
            severity=("CPWF" if v.friendly else "UNKNOWN"),
            current_zones=[],
            last_lat=None,
            last_lon=None,
            last_ts=None,
        )


async def _process_position(
    *,
    vessel: Vessel,
    ts: datetime,
    lat: float,
    lon: float,
    sog: float | None,
    cog: float | None,
    raw: dict[str, Any],
    store: Store,
    zones: ZoneIndex,
    bus: EventBus | None = None,
) -> None:
    """Persist the position and emit zone-transition events when the set changes."""
    slug = _slug(vessel.name)

    store.insert_position(
        mmsi=vessel.mmsi or "",
        ts=ts,
        lat=lat,
        lon=lon,
        sog=sog,
        cog=cog,
        raw=raw,
    )

    new_zones = zones.at(lat, lon)
    new_zone_ids = sorted(z.id for z in new_zones)
    severity = zones.severity_for(new_zones)
    if vessel.friendly:
        severity = "CPWF"

    prev = store.get_status(slug) or {}
    prev_zone_ids = sorted(prev.get("current_zones") or [])

    # Emit ENTERED / LEFT events for each zone that changed.
    entered = set(new_zone_ids) - set(prev_zone_ids)
    left = set(prev_zone_ids) - set(new_zone_ids)

    name_by_id = {z.id: z.name for z in zones.zones}

    def _broadcast_event(event_payload: dict[str, Any]) -> None:
        if bus is not None:
            bus.publish("event", event_payload)
        # Fire-and-forget webhook notification for CRITICAL events.
        if event_payload.get("severity") == "CRITICAL":
            asyncio.create_task(_notify_safe(event_payload))

    zone_by_id: dict[str, Zone] = {z.id: z for z in zones.zones}

    for zid in sorted(entered):
        store.insert_event(
            vessel_slug=slug,
            vessel_name=vessel.name,
            mmsi=vessel.mmsi,
            ts=ts,
            event_type="ZONE_ENTERED",
            zone_id=zid,
            zone_name=name_by_id.get(zid, zid),
            severity=severity,
            lat=lat,
            lon=lon,
            payload={"sog_knots": sog, "cog_deg": cog},
        )
        logger.info("event ZONE_ENTERED %s -> %s", vessel.name, zid)
        _broadcast_event({
            "vessel_slug": slug, "vessel_name": vessel.name,
            "mission": vessel.mission,
            "ts": ts.isoformat(), "event_type": "ZONE_ENTERED",
            "zone_id": zid, "zone_name": name_by_id.get(zid, zid),
            "severity": severity, "lat": lat, "lon": lon,
        })

        # P3-T07: emit a public /incident/<slug> page for protected-zone
        # entries that cross the WATCH bar. Fishery subareas and the
        # CPWF friendly fleet are intentionally skipped here — those
        # belong in the live event log, not on a shareable incident
        # page.
        zone = zone_by_id.get(zid)
        if (
            severity in _INCIDENT_SEVERITIES
            and zone is not None
            and zone.category in _INCIDENT_ZONE_CATEGORIES
        ):
            asyncio.create_task(
                _emit_incident_safe(
                    store,
                    IncidentPayload(
                        vessel_slug=slug,
                        vessel_name=vessel.name,
                        vessel_flag=vessel.flag,
                        event_type="ZONE_ENTERED",
                        zone_code=zid,
                        severity=severity,
                        detected_at=ts,
                        position_lat=lat,
                        position_lon=lon,
                        details={
                            "zone_name": zone.name,
                            "zone_category": zone.category,
                            "sog_knots": sog,
                            "cog_deg": cog,
                        },
                        sources=[
                            {
                                "url": "https://www.ccamlr.org/",
                                "title": "CCAMLR — Convention Area & MPAs",
                            },
                            {
                                "url": "https://aisstream.io/",
                                "title": "Public AIS via AISStream.io",
                            },
                        ],
                    ),
                )
            )

    for zid in sorted(left):
        store.insert_event(
            vessel_slug=slug,
            vessel_name=vessel.name,
            mmsi=vessel.mmsi,
            ts=ts,
            event_type="ZONE_LEFT",
            zone_id=zid,
            zone_name=name_by_id.get(zid, zid),
            severity=severity,
            lat=lat,
            lon=lon,
        )
        logger.info("event ZONE_LEFT %s <- %s", vessel.name, zid)
        _broadcast_event({
            "vessel_slug": slug, "vessel_name": vessel.name,
            "mission": vessel.mission,
            "ts": ts.isoformat(), "event_type": "ZONE_LEFT",
            "zone_id": zid, "zone_name": name_by_id.get(zid, zid),
            "severity": severity, "lat": lat, "lon": lon,
        })

    # Severity escalation event (e.g. NORMAL -> CRITICAL).
    if prev.get("severity") and prev["severity"] != severity:
        store.insert_event(
            vessel_slug=slug,
            vessel_name=vessel.name,
            mmsi=vessel.mmsi,
            ts=ts,
            event_type="SEVERITY_CHANGED",
            severity=severity,
            lat=lat,
            lon=lon,
            payload={"from": prev["severity"], "to": severity},
        )
        _broadcast_event({
            "vessel_slug": slug, "vessel_name": vessel.name,
            "mission": vessel.mission,
            "ts": ts.isoformat(), "event_type": "SEVERITY_CHANGED",
            "severity": severity, "lat": lat, "lon": lon,
            "payload": {"from": prev["severity"], "to": severity},
        })

    store.upsert_status(
        vessel_slug=slug,
        vessel_name=vessel.name,
        mmsi=vessel.mmsi,
        imo=vessel.imo,
        flag=vessel.flag,
        severity=severity,
        current_zones=new_zone_ids,
        last_lat=lat,
        last_lon=lon,
        last_ts=ts,
    )

    if bus is not None:
        bus.publish("position", {
            "slug": slug, "name": vessel.name, "mmsi": vessel.mmsi,
            "lat": lat, "lon": lon, "ts": ts.isoformat(),
            "sog_knots": sog, "cog_deg": cog,
            "severity": severity, "zones": new_zone_ids,
        })


async def run_aisstream_worker(
    *,
    fleet: Fleet,
    store: Store,
    zones: ZoneIndex,
    bus: EventBus | None = None,
) -> None:
    """Subscribe to AISStream.io and persist + classify every position."""
    _seed_status(fleet, store, zones)

    api_key = os.getenv("AISSTREAM_API_KEY")
    by_mmsi: dict[str, Vessel] = {v.mmsi: v for v in fleet.vessels if v.mmsi}
    mmsi_list = list(by_mmsi.keys())

    if not api_key:
        logger.warning(
            "AISSTREAM_API_KEY missing — skipping live AIS feed. "
            "The dashboard will still serve cached GFW data."
        )
        return
    if not mmsi_list:
        logger.warning("No MMSIs in fleet — AISStream subscription skipped.")
        return

    sub_payload = {
        "APIKey": api_key,
        "BoundingBoxes": [SOUTHERN_OCEAN_BBOX],
        "FiltersShipMMSI": mmsi_list,
        "FilterMessageTypes": ["PositionReport"],
    }

    backoff = 2.0
    while True:
        try:
            async with websockets.connect(AISSTREAM_URL, ping_interval=30) as ws:
                await ws.send(json.dumps(sub_payload))
                logger.info("aisstream connected — tracking %d MMSIs", len(mmsi_list))
                backoff = 2.0
                async for raw in ws:
                    try:
                        msg = json.loads(raw)
                    except json.JSONDecodeError:
                        continue
                    if msg.get("MessageType") != "PositionReport":
                        continue
                    meta = msg.get("MetaData") or {}
                    body = (msg.get("Message") or {}).get("PositionReport") or {}

                    mmsi = str(meta.get("MMSI") or body.get("UserID") or "").strip()
                    vessel = by_mmsi.get(mmsi)
                    if not vessel:
                        continue
                    lat = body.get("Latitude") or meta.get("latitude")
                    lon = body.get("Longitude") or meta.get("longitude")
                    if lat is None or lon is None:
                        continue
                    ts = _coerce_ts(meta.get("time_utc"))
                    try:
                        await _process_position(
                            vessel=vessel,
                            ts=ts,
                            lat=float(lat),
                            lon=float(lon),
                            sog=body.get("Sog"),
                            cog=body.get("Cog"),
                            raw=msg,
                            store=store,
                            zones=zones,
                            bus=bus,
                        )
                    except Exception:  # noqa: BLE001
                        logger.exception("failed to process AIS message for %s", vessel.name)
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001
            logger.warning("aisstream socket error: %s — reconnecting in %.0fs", exc, backoff)
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 60)


# ---------------------------------------------------------------------------
# GFW profile refresher
# ---------------------------------------------------------------------------


def _seed_severity_from_profiles(
    profiles: Iterable[dict[str, Any]],
    fleet: Fleet,
    store: Store,
) -> None:
    """Take the freshly built profiles and update vessel_status severity.

    This is the "non-AIS" severity contribution: AIS gaps + encounters +
    loitering aggregated by :func:`enriched_severity`. It does not move a
    vessel out of CPWF / does not override a *higher* live severity (e.g.
    CRITICAL from being inside an MPA right now).

    The full scoring trace is also baked into each profile under ``scoring``
    so the API can answer "why is this vessel SUSPICIOUS?" without re-running
    the engine.
    """
    by_slug = {_slug(v.name): v for v in fleet.vessels}

    for profile in profiles:
        ident = profile.get("identity") or {}
        slug = _slug(ident.get("name", ""))
        if not slug or slug not in by_slug:
            continue
        vessel = by_slug[slug]

        scored = score_severity(profile)
        # Stamp the trace onto the profile so the UI can render it.
        profile["scoring"] = scored

        if vessel.friendly:
            continue

        sev = scored["severity"]
        existing = store.get_status(slug) or {}
        if existing.get("severity") in ("CRITICAL",):
            continue  # don't overwrite live CRITICAL with offline scoring

        store.upsert_status(
            vessel_slug=slug,
            vessel_name=vessel.name,
            mmsi=vessel.mmsi,
            imo=vessel.imo,
            flag=vessel.flag,
            severity=sev,
            current_zones=existing.get("current_zones") or [],
            last_lat=existing.get("last_lat"),
            last_lon=existing.get("last_lon"),
            last_ts=_iso_to_dt(existing.get("last_ts")),
        )


def _iso_to_dt(value: Any) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    try:
        return datetime.fromisoformat(str(value))
    except ValueError:
        return None


_SEVERITY_ENGINE: SeverityEngine | None = None


def _severity_engine() -> SeverityEngine:
    """Lazy singleton — keeps test isolation cheap and avoids loading at import."""
    global _SEVERITY_ENGINE
    if _SEVERITY_ENGINE is None:
        _SEVERITY_ENGINE = SeverityEngine()
    return _SEVERITY_ENGINE


def score_severity(profile: dict[str, Any]) -> dict[str, Any]:
    """Score a profile and return the full ``{severity, score, trace}`` dict.

    Use this when you want the trace for the UI. For the bare label, see
    :func:`enriched_severity`, which returns just the string.
    """
    return _severity_engine().score(profile)


def enriched_severity(profile: dict[str, Any]) -> str:
    """Backwards-compatible label-only wrapper around the rule engine.

    All scoring decisions (which signals contribute, which thresholds apply,
    which lists short-circuit to CRITICAL) live in
    ``config/severity_rules.json`` so the dashboard can show *why* a vessel
    is flagged without code-reading.
    """
    return _severity_engine().score(profile)["severity"]


def seed_profiles_from_disk(
    *, fleet: Fleet, store: Store, profiles_dir: str | _Path = "data/profiles"
) -> int:
    """Bootstrap the cache from previously generated ``data/profiles/*.json``.

    Lets the dashboard show meaningful data on a fresh install without forcing
    an immediate GFW round-trip. Returns the number of profiles loaded.
    """
    p = _Path(profiles_dir)
    if not p.exists():
        return 0

    gen_at, existing = store.load_profiles()
    if existing:
        return 0

    profiles: list[dict[str, Any]] = []
    for path in sorted(p.glob("*.json")):
        try:
            profiles.append(_json.loads(path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            continue
    if not profiles:
        return 0
    store.save_profiles(profiles)
    _seed_severity_from_profiles(profiles, fleet, store)

    # Seed last-known positions from the profile so the map isn't empty.
    for prof in profiles:
        ident = prof.get("identity") or {}
        slug = _slug(ident.get("name", ""))
        last = (prof.get("activity") or {}).get("last_position") or {}
        if slug and last.get("lat") is not None:
            existing = store.get_status(slug) or {}
            store.upsert_status(
                vessel_slug=slug,
                vessel_name=ident.get("name"),
                mmsi=ident.get("mmsi"),
                imo=ident.get("imo"),
                flag=ident.get("flag"),
                severity=existing.get("severity") or "NORMAL",
                current_zones=existing.get("current_zones") or [],
                last_lat=last.get("lat"),
                last_lon=last.get("lon"),
                last_ts=_iso_to_dt(last.get("ts")),
            )
    logger.info("seeded %d profiles from %s", len(profiles), p)
    return len(profiles)


async def run_gfw_refresher(*, fleet: Fleet, store: Store) -> None:
    """Periodically refresh the GFW-enriched OSINT profiles."""
    interval_h = float(os.getenv("GFW_REFRESH_HOURS", "6"))
    api_key = os.getenv("GFW_API_KEY")
    if not api_key:
        logger.warning("GFW_API_KEY missing — profile refresher disabled. "
                       "The dashboard will keep using whatever is in the cache.")
        return

    # Run once on boot if cache is empty / stale, then on a schedule.
    while True:
        gen_at, _ = store.load_profiles()
        stale = (
            gen_at is None
            or (datetime.now(UTC) - gen_at).total_seconds() > interval_h * 3600
        )
        if stale:
            try:
                logger.info("refreshing GFW profiles (interval=%.1fh)", interval_h)
                async with GFWClient(api_key=api_key) as client:
                    profiles = await build_all_profiles(fleet.vessels, client=client)
                store.save_profiles(profiles)
                _seed_severity_from_profiles(profiles, fleet, store)
                logger.info("GFW refresh OK — %d profiles", len(profiles))
            except asyncio.CancelledError:
                raise
            except Exception:  # noqa: BLE001
                logger.exception("GFW refresh failed; will retry next cycle")
        await asyncio.sleep(interval_h * 3600)
