"""Build a structured OSINT profile per vessel.

Aggregates registry identity (from ``krill_fleet.json``), GFW activity, and
analyser outputs into a single JSON card written to ``data/profiles/``.
"""
from __future__ import annotations

import json
import logging
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from .ais_monitor import GapAlert, analyse_gaps
from .gfw_client import GFWClient
from .reefer_watch import (
    extract_encounter_counterparties,
    load_reefers,
    reefer_hit_count,
)
from .vessel_db import Vessel
from .watchlist import Watchlist

logger = logging.getLogger(__name__)


def _extract_vessel_id(body: dict[str, Any], *, query: str, expected_field: str) -> str | None:
    """Walk a GFW vessel-search response and return the first matching internal id.

    GFW response shape::

        data.entries[].selfReportedInfo[]
            { id, imo, ssvid, shipname, flag, matchFields, ... }

    A query for IMO ``X`` may return entries whose ``imo`` field equals ``X``
    *and* unrelated entries with ``matchFields == "NO_MATCH"`` (fuzzy fallback).
    We keep only entries where ``matchFields`` is not ``NO_MATCH`` *and* where
    the expected identifier field literally matches the query.
    """
    if not isinstance(body, dict):
        return None
    entries = body.get("entries") or []
    for ent in entries:
        for sri in ent.get("selfReportedInfo") or []:
            if sri.get("matchFields") == "NO_MATCH":
                continue
            if str(sri.get(expected_field, "")).strip() != str(query).strip():
                continue
            vid = sri.get("id") or sri.get("vesselId")
            if vid:
                return vid
    return None


async def _resolve_vessel_id(client: GFWClient, vessel: Vessel) -> str | None:
    """Resolve a GFW internal vessel id from IMO, then MMSI as fallback."""
    if not vessel.has_identifiers:
        return None

    # Try IMO first.
    if vessel.imo:
        try:
            body = await client.search_vessel(imo=vessel.imo)
            vid = _extract_vessel_id(body, query=vessel.imo, expected_field="imo")
            if vid:
                logger.debug("resolved %s via IMO %s -> %s", vessel.name, vessel.imo, vid)
                return vid
        except Exception as exc:  # noqa: BLE001
            logger.warning("IMO search failed for %s: %s", vessel.name, exc)

    # Fall back to MMSI (GFW field name is ``ssvid``).
    if vessel.mmsi:
        try:
            body = await client.search_vessel(mmsi=vessel.mmsi)
            vid = _extract_vessel_id(body, query=vessel.mmsi, expected_field="ssvid")
            if vid:
                logger.debug("resolved %s via MMSI %s -> %s", vessel.name, vessel.mmsi, vid)
                return vid
        except Exception as exc:  # noqa: BLE001
            logger.warning("MMSI search failed for %s: %s", vessel.name, exc)

    return None


def _iso(s: Any) -> datetime | None:
    """Parse a flexible ISO-8601 timestamp; tolerates ``Z`` suffix."""
    if isinstance(s, dict):
        s = s.get("time") or s.get("timestamp")
    if not s:
        return None
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        return None


def _last_position(events: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Return the position from the most recent event, if available.

    GFW v3 events expose a flat top-level ``position`` and ``end`` timestamp.
    """
    best: tuple[datetime, dict[str, Any]] | None = None
    for ev in events:
        ts = _iso(ev.get("end")) or _iso(ev.get("start"))
        pos = ev.get("position") or {}
        if not (ts and isinstance(pos, dict) and pos.get("lat") is not None):
            continue
        if best is None or ts > best[0]:
            best = (ts, {"lat": pos.get("lat"), "lon": pos.get("lon"), "ts": ts.isoformat()})
    return best[1] if best else None


def _summarise_event_regions(
    events: list[dict[str, Any]],
) -> dict[str, Any]:
    """Walk events looking at the GFW-native ``regions`` block.

    Each event payload from the GFW v3 events API carries a ``regions``
    object whose lists pre-classify the event location against the most
    authoritative geofences GFW indexes:

    * ``mpa`` — any Marine Protected Area
    * ``mpaNoTake`` — strict no-take zones
    * ``mpaNoTakePartial`` — zones with partial protection
    * ``rfmo`` — regional fisheries management orgs (e.g. CCAMLR, IWC)
    * ``fao`` / ``majorFao`` — FAO statistical zones
    * ``eez`` / ``eez12Nm`` — coastal-state jurisdiction
    * ``highSeas`` — international waters

    These are *more accurate* than our hand-curated bbox polygons in
    ``config/ccamlr_areas.geojson`` (which the metadata explicitly warns
    "are simplified envelopes intended for monitoring"). Surfacing them
    on the profile lets a journalist quote "X fishing events inside CCAMLR
    no-take zones, source: GFW" instead of "X fishing events inside our
    own simplified bbox of CCAMLR no-take zones".

    Returned shape::

        {
          "events_total": int,
          "events_in_mpa": int,
          "events_in_mpa_no_take": int,
          "events_in_ccamlr": int,
          "events_on_high_seas": int,
          "fao_zones": ["48", "48.1", ...],
          "rfmos": ["CCAMLR", "IWC", ...],
        }
    """
    counts = {
        "events_total": len(events),
        "events_in_mpa": 0,
        "events_in_mpa_no_take": 0,
        "events_in_ccamlr": 0,
        "events_on_high_seas": 0,
    }
    fao_zones: set[str] = set()
    rfmos: set[str] = set()
    for ev in events:
        regions = ev.get("regions") or {}
        if not isinstance(regions, dict):
            continue
        if regions.get("mpa"):
            counts["events_in_mpa"] += 1
        if regions.get("mpaNoTake") or regions.get("mpaNoTakePartial"):
            counts["events_in_mpa_no_take"] += 1
        if regions.get("highSeas"):
            counts["events_on_high_seas"] += 1
        for fao in regions.get("fao") or []:
            fao_zones.add(str(fao))
        for rfmo in regions.get("rfmo") or []:
            r = str(rfmo).upper()
            rfmos.add(r)
            if r == "CCAMLR":
                counts["events_in_ccamlr"] += 1
    return {
        **counts,
        "fao_zones": sorted(fao_zones),
        "rfmos": sorted(rfmos),
    }


def _sum_fishing_hours(events: list[dict[str, Any]]) -> float:
    """Sum durations of fishing events, in hours."""
    total = 0.0
    for ev in events:
        ds = _iso(ev.get("start"))
        de = _iso(ev.get("end"))
        if not (ds and de):
            continue
        total += max(0.0, (de - ds).total_seconds() / 3600.0)
    return total


async def build_profile(
    vessel: Vessel,
    *,
    client: GFWClient,
    lookback_days: int = 90,
    zones_path: str | Path = "config/ccamlr_areas.geojson",
    suspicious_hours: float = 6.0,
    critical_hours: float = 24.0,
    watchlist: Watchlist | None = None,
) -> dict[str, Any]:
    """Build a single vessel's OSINT profile.

    Args:
        vessel: The vessel record.
        client: An *open* :class:`GFWClient` (use ``async with``).
        lookback_days: Time window for activity stats.

    Returns:
        Dict ready to be JSON-serialised.
    """
    end = datetime.now(UTC)
    start = end - timedelta(days=lookback_days)

    profile: dict[str, Any] = {
        "identity": {
            "name": vessel.name,
            "imo": vessel.imo,
            "mmsi": vessel.mmsi,
            "flag": vessel.flag,
            "operator": vessel.operator,
            "registered_owner": vessel.registered_owner,
            "length_m": vessel.length_m,
            "built": vessel.built,
            "vessel_type": vessel.vessel_type,
            "status": vessel.status,
            "friendly": vessel.friendly,
            "notes": vessel.notes,
        },
        "lookback": {
            "start": start.isoformat(),
            "end": end.isoformat(),
            "days": lookback_days,
        },
        "activity": {
            "last_position": None,
            "fishing_hours": 0.0,
            "encounter_count": 0,
            "loitering_count": 0,
            "encounters": [],
            "reefer_encounter_count": 0,
        },
        "risk": {
            "ais_gaps_total": 0,
            "ais_gaps_suspicious": 0,
            "ais_gaps_critical": 0,
            "fishing_in_mpa": False,
            "indicators": [],
            "watchlist_hits": [],
            "reefer_hits": [],
        },
        "alerts": [],
        "generated_at": datetime.now(UTC).isoformat(),
    }

    # Watchlist cross-check runs even for vessels with no GFW match — the
    # IUU / sanctions list is independent of activity data.
    if watchlist is not None:
        hits = watchlist.check(imo=vessel.imo, name=vessel.name, operator=vessel.operator)
        profile["risk"]["watchlist_hits"] = [h.to_dict() for h in hits]

    if vessel.friendly:
        profile["risk"]["indicators"].append("friendly_vessel — monitoring only")
        return profile

    vessel_id = await _resolve_vessel_id(client, vessel)
    if not vessel_id:
        profile["risk"]["indicators"].append(
            "no_gfw_match — IMO/MMSI not resolvable in GFW vessel-identity dataset"
        )
        return profile

    gap_events = await client.get_ais_gaps(vessel_id, start, end)
    fishing_events = await client.get_fishing_events(vessel_id, start, end)
    encounter_events = await client.get_encounters(vessel_id, start, end)
    loitering_events = await client.get_loitering(vessel_id, start, end)

    alerts: list[GapAlert] = analyse_gaps(
        gap_events,
        vessel_name=vessel.name,
        vessel_mmsi=vessel.mmsi,
        vessel_imo=vessel.imo,
        zones_path=zones_path,
        suspicious_hours=suspicious_hours,
        critical_hours=critical_hours,
    )

    profile["activity"]["last_position"] = (
        _last_position(fishing_events)
        or _last_position(gap_events)
        or _last_position(encounter_events)
    )
    profile["activity"]["fishing_hours"] = round(_sum_fishing_hours(fishing_events), 1)
    profile["activity"]["encounter_count"] = len(encounter_events)
    profile["activity"]["loitering_count"] = len(loitering_events)

    # GFW-native zone enrichment — uses the authoritative regions block on
    # each event instead of our simplified bbox polygons. Surfaces FAO/RFMO
    # tags + counts of fishing events inside MPAs, no-take zones, CCAMLR,
    # and on the high seas. Drives the `fishing_in_mpa` risk flag below.
    fishing_regions = _summarise_event_regions(fishing_events)
    profile["activity"]["fishing_regions"] = fishing_regions
    profile["risk"]["fishing_in_mpa"] = fishing_regions["events_in_mpa"] > 0
    profile["risk"]["fishing_in_mpa_no_take"] = (
        fishing_regions["events_in_mpa_no_take"] > 0
    )
    profile["risk"]["fishing_in_ccamlr"] = fishing_regions["events_in_ccamlr"] > 0

    # Extract encounter counterparties + cross-check the curated reefer
    # watchlist. A matched reefer is the strongest single piece of evidence
    # for an unreported transshipment, so it surfaces as both a structured
    # entry on activity and a risk indicator that feeds severity scoring.
    reefers = load_reefers()
    extracted = extract_encounter_counterparties(encounter_events, reefers)
    profile["activity"]["encounters"] = extracted
    profile["activity"]["reefer_encounter_count"] = reefer_hit_count(extracted)
    profile["risk"]["reefer_hits"] = [
        {
            "reefer_id": e["reefer_match"]["id"],
            "reefer_name": e["reefer_match"]["name"],
            "operator": e["reefer_match"].get("operator"),
            "matched_field": e["reefer_match"]["matched_field"],
            "matched_value": e["reefer_match"]["matched_value"],
            "encounter_start": e.get("start"),
            "encounter_end": e.get("end"),
            "lat": e.get("lat"),
            "lon": e.get("lon"),
        }
        for e in extracted
        if e.get("reefer_match")
    ]

    profile["risk"]["ais_gaps_total"] = len(alerts)
    profile["risk"]["ais_gaps_suspicious"] = sum(1 for a in alerts if a.severity == "SUSPICIOUS")
    profile["risk"]["ais_gaps_critical"] = sum(1 for a in alerts if a.severity == "CRITICAL")
    profile["alerts"] = [a.to_dict() for a in alerts]

    indicators: list[str] = []
    if profile["risk"]["ais_gaps_critical"] > 0:
        indicators.append("ais_gap_in_protected_zone")
    if profile["risk"]["ais_gaps_suspicious"] >= 3:
        indicators.append("repeated_ais_shutdowns")
    if profile["activity"]["encounter_count"] > 0:
        indicators.append("at_sea_encounters_detected")
    if profile["activity"]["loitering_count"] > 2:
        indicators.append("frequent_loitering")
    if profile["activity"]["reefer_encounter_count"] > 0:
        indicators.append("transshipment_with_known_reefer")
    # GFW-native MPA classification — strongest single signal of "fishing
    # where you legally cannot". The GFW-native indicator is more reliable
    # than our simplified bbox check; we still keep the simplified-bbox
    # path as a safety net but only the GFW-native flag drives indicators.
    if profile["risk"].get("fishing_in_mpa_no_take"):
        indicators.append("fishing_in_no_take_mpa_per_gfw")
    elif profile["risk"].get("fishing_in_mpa"):
        indicators.append("fishing_in_mpa_per_gfw")
    for h in profile["risk"]["watchlist_hits"]:
        if h["list"].startswith("CCAMLR-IUU"):
            indicators.append("iuu_listed_vessel")
        elif "SANCTIONS" in h["list"] or h["list"].startswith("OFAC"):
            indicators.append("sanctioned_entity")
        elif h["list"] == "OPERATOR-WATCH":
            indicators.append("operator_red_flagged")
    profile["risk"]["indicators"] = sorted(set(indicators))

    return profile


async def build_all_profiles(
    vessels: list[Vessel],
    *,
    client: GFWClient,
    out_dir: str | Path = "data/profiles",
    watchlist: Watchlist | None = None,
    **kwargs: Any,
) -> list[dict[str, Any]]:
    """Build profiles for many vessels, writing each to ``out_dir/{slug}.json``."""
    out_path = Path(out_dir)
    out_path.mkdir(parents=True, exist_ok=True)

    if watchlist is None:
        try:
            watchlist = Watchlist()
        except Exception:  # noqa: BLE001
            watchlist = None

    profiles: list[dict[str, Any]] = []
    for vessel in vessels:
        try:
            profile = await build_profile(vessel, client=client, watchlist=watchlist, **kwargs)
        except Exception as exc:  # noqa: BLE001
            logger.exception("profile build failed for %s", vessel.name)
            profile = {
                "identity": {"name": vessel.name},
                "error": str(exc),
                "generated_at": datetime.now(UTC).isoformat(),
            }
        slug = vessel.name.lower().replace(" ", "_")
        with (out_path / f"{slug}.json").open("w", encoding="utf-8") as fh:
            json.dump(profile, fh, ensure_ascii=False, indent=2)
        profiles.append(profile)
    return profiles
