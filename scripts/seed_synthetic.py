#!/usr/bin/env python3
"""Seed DuckDB with 7 days of synthetic AIS data for development / testing.

Produces:
  - 1-hour cadence positions for all 14 fleet vessels (slow tracks in Subareas 48.1-48.4)
  - One fleet vessel (Antarctic Endurance) briefly enters MPA-SOISS (severity event)
  - 8 ambient non-fleet vessels (Chinese reefers, Russian trawlers, Cyprus cargo)
  - 5-10 vessel_events spanning the 7-day window
"""
from __future__ import annotations

import json
import math
import os
import random
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from server.store import Store  # noqa: E402

random.seed(42)

DB_PATH = os.getenv("KRILL_DB_PATH", str(ROOT / "data" / "krill_watch.duckdb"))
FLEET_PATH = ROOT / "config" / "krill_fleet.json"

NOW = datetime.now(UTC)
START = NOW - timedelta(days=7)
HOURS = 7 * 24  # 168 position points per vessel


def _lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def _jitter(v: float, scale: float) -> float:
    return v + random.gauss(0, scale)


def _slow_track(
    start_lat: float,
    start_lon: float,
    end_lat: float,
    end_lon: float,
    hours: int,
    noise_lat: float = 0.05,
    noise_lon: float = 0.05,
) -> list[tuple[float, float]]:
    """Return a list of (lat, lon) tuples for a slow trawling track."""
    track: list[tuple[float, float]] = []
    for h in range(hours):
        t = h / max(hours - 1, 1)
        lat = _lerp(start_lat, end_lat, t) + random.gauss(0, noise_lat)
        lon = _lerp(start_lon, end_lon, t) + random.gauss(0, noise_lon)
        track.append((lat, lon))
    return track


def _distance_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Rough great-circle distance in nautical miles."""
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    c = 2 * math.asin(math.sqrt(a))
    return c * 3440.065  # Earth radius in nm


# ---------------------------------------------------------------------------
# Fleet vessel tracks: operate in Subareas 48.1-48.4
# Each vessel gets a random start/end within its assigned subarea
# ---------------------------------------------------------------------------

SUBAREA_BOXES = {
    "48.1": (-70.0, -62.0, -65.0, -55.0),   # (lon_min, lat_min, lon_max, lat_max)
    "48.2": (-52.0, -64.0, -25.0, -58.0),
    "48.3": (-40.0, -58.0, -23.0, -52.0),
    "48.4": (-35.0, -62.0, -20.0, -56.0),
}

# MPA-SOISS centre (South Orkney Island Shelf South MPA)
MPA_LAT, MPA_LON = -60.4, -42.7


def _random_point_in_box(box: tuple[float, float, float, float]) -> tuple[float, float]:
    lon_min, lat_min, lon_max, lat_max = box
    return (
        random.uniform(lat_min, lat_max),
        random.uniform(lon_min, lon_max),
    )


def main() -> None:
    store = Store(DB_PATH)
    print(f"Seeding {DB_PATH}")

    with open(FLEET_PATH) as f:
        fleet_data = json.load(f)

    fleet_vessels = fleet_data["vessels"]

    # Assign subareas cyclically
    subareas = list(SUBAREA_BOXES.keys())
    vessel_slugs: dict[str, str] = {}

    total_positions = 0
    total_events = 0

    # ---- Fleet vessels -------------------------------------------------------
    for idx, vessel in enumerate(fleet_vessels):
        mmsi = vessel.get("mmsi")
        name = vessel["name"]
        slug = name.lower().replace(" ", "_")
        vessel_slugs[mmsi] = slug

        if not mmsi:
            continue

        is_endurance = name == "Antarctic Endurance"
        subarea_key = subareas[idx % len(subareas)]
        box = SUBAREA_BOXES[subarea_key]

        start_lat, start_lon = _random_point_in_box(box)
        end_lat, end_lon = _random_point_in_box(box)

        # Antarctic Endurance: route through MPA-SOISS around hour 48-72
        if is_endurance:
            # Build a three-leg track: normal → MPA approach → normal departure
            leg1_hours = 48
            mpa_hours = 24  # in MPA
            leg3_hours = HOURS - leg1_hours - mpa_hours

            start_lat, start_lon = _random_point_in_box(SUBAREA_BOXES["48.2"])
            mpa_entry_lat = MPA_LAT + random.uniform(-0.3, 0.3)
            mpa_entry_lon = MPA_LON + random.uniform(-0.5, 0.5)
            end_lat, end_lon = _random_point_in_box(SUBAREA_BOXES["48.2"])

            leg1 = _slow_track(start_lat, start_lon, mpa_entry_lat, mpa_entry_lon, leg1_hours)
            leg2 = _slow_track(mpa_entry_lat, mpa_entry_lon, mpa_entry_lat + 0.2, mpa_entry_lon + 0.3, mpa_hours, 0.02, 0.02)
            leg3 = _slow_track(mpa_entry_lat, mpa_entry_lon, end_lat, end_lon, leg3_hours)
            positions = leg1 + leg2 + leg3
        else:
            positions = _slow_track(start_lat, start_lon, end_lat, end_lon, HOURS)

        sog_base = random.uniform(2.0, 5.5)  # slow krill trawling speed

        for h, (lat, lon) in enumerate(positions[:HOURS]):
            ts = START + timedelta(hours=h)
            store.insert_position(
                mmsi=mmsi,
                ts=ts,
                lat=lat,
                lon=lon,
                sog=_jitter(sog_base, 0.3),
                cog=random.uniform(0, 360),
                heading=random.uniform(0, 360),
                nav_status="FISHING" if not vessel.get("friendly") else "UNDER_WAY_USING_ENGINE",
                raw={"source": "synthetic"},
            )
            total_positions += 1

        # Upsert status
        last_lat, last_lon = positions[-1]
        store.upsert_status(
            vessel_slug=slug,
            vessel_name=name,
            mmsi=mmsi,
            imo=vessel.get("imo"),
            flag=vessel.get("flag"),
            severity="CPWF" if vessel.get("friendly") else ("CRITICAL" if is_endurance else "ELEVATED"),
            current_zones=[subarea_key],
            last_lat=last_lat,
            last_lon=last_lon,
            last_ts=NOW - timedelta(minutes=random.randint(5, 120)),
        )

        print(f"  {name}: {len(positions[:HOURS])} positions in {subarea_key}")

    # ---- MPA entry events for Antarctic Endurance ----------------------------
    endurance_slug = "antarctic_endurance"
    mpa_entry_ts = START + timedelta(hours=48)
    store.insert_event(
        vessel_slug=endurance_slug,
        vessel_name="Antarctic Endurance",
        mmsi="257400000",
        ts=mpa_entry_ts,
        event_type="ZONE_ENTERED",
        zone_id="MPA-SOISS",
        zone_name="South Orkney Islands Shelf South MPA",
        severity="CRITICAL",
        lat=MPA_LAT + 0.1,
        lon=MPA_LON - 0.2,
        payload={"note": "synthetic MPA incursion"},
    )
    store.insert_event(
        vessel_slug=endurance_slug,
        vessel_name="Antarctic Endurance",
        mmsi="257400000",
        ts=mpa_entry_ts + timedelta(hours=24),
        event_type="ZONE_LEFT",
        zone_id="MPA-SOISS",
        zone_name="South Orkney Islands Shelf South MPA",
        severity="ELEVATED",
        lat=MPA_LAT + 0.5,
        lon=MPA_LON + 0.8,
        payload={"duration_h": 24},
    )
    store.insert_event(
        vessel_slug=endurance_slug,
        vessel_name="Antarctic Endurance",
        mmsi="257400000",
        ts=mpa_entry_ts - timedelta(hours=2),
        event_type="SEVERITY_CHANGED",
        zone_id=None,
        zone_name=None,
        severity="CRITICAL",
        lat=MPA_LAT + 0.3,
        lon=MPA_LON - 0.4,
        payload={"from": "ELEVATED", "to": "CRITICAL"},
    )
    total_events += 3

    # Additional fleet events
    extra_events = [
        ("saga_sea", "Saga Sea", "259539000", 12, "AIS_GAP_OPENED", "48.3", None, "ELEVATED"),
        ("saga_sea", "Saga Sea", "259539000", 36, "AIS_GAP_CLOSED", "48.3", None, "ELEVATED"),
        ("fu_xing_hai", "Fu Xing Hai", "477252700", 72, "ZONE_ENTERED", "48.2", "CCAMLR Subarea 48.2", "ELEVATED"),
        ("shen_lan", "Shen Lan", "412549114", 100, "ZONE_ENTERED", "48.1", "CCAMLR Subarea 48.1", "ELEVATED"),
        ("antarctic_sea", "Antarctic Sea", "258139000", 48, "AIS_GAP_OPENED", "48.1", None, "HIGH"),
        ("antarctic_sea", "Antarctic Sea", "258139000", 60, "AIS_GAP_CLOSED", "48.1", None, "HIGH"),
    ]

    for slug, vname, mmsi, h_offset, evt_type, zone_id, zone_name, severity in extra_events:
        ts = START + timedelta(hours=h_offset)
        box = SUBAREA_BOXES.get(zone_id, SUBAREA_BOXES["48.1"])
        lat, lon = _random_point_in_box(box)
        store.insert_event(
            vessel_slug=slug,
            vessel_name=vname,
            mmsi=mmsi,
            ts=ts,
            event_type=evt_type,
            zone_id=zone_id,
            zone_name=zone_name or f"CCAMLR Subarea {zone_id}",
            severity=severity,
            lat=lat,
            lon=lon,
        )
        total_events += 1

    # ---- Ambient non-fleet vessels --------------------------------------------
    ambient_vessels = [
        # (mmsi, name, flag, type, subarea)
        ("412201001", "Hai Yang 21", "CHN", "Reefer", "48.2"),
        ("412201002", "Hai Yang 34", "CHN", "Reefer", "48.3"),
        ("412201003", "Jin Tong 8", "CHN", "Trawler", "48.1"),
        ("273401001", "Kapitan Volkov", "RUS", "Trawler", "48.4"),
        ("273401002", "Severny Polyus", "RUS", "Trawler", "48.1"),
        ("209101001", "Cobija Star", "CYP", "Cargo", "48.2"),
        ("209101002", "Nicosia Mariner", "CYP", "Cargo", "48.3"),
        ("477301001", "Pacific Bridge", "HKG", "Reefer", "48.4"),
    ]

    fleet_mmsis = {v["mmsi"] for v in fleet_vessels if v.get("mmsi")}

    for mmsi, name, flag, vtype, subarea_key in ambient_vessels:
        assert mmsi not in fleet_mmsis, f"Ambient MMSI {mmsi} conflicts with fleet"
        box = SUBAREA_BOXES[subarea_key]
        start_lat, start_lon = _random_point_in_box(box)
        end_lat, end_lon = _random_point_in_box(box)
        sog = random.uniform(5.0, 12.0)
        positions = _slow_track(start_lat, start_lon, end_lat, end_lon, HOURS, 0.08, 0.08)

        for h, (lat, lon) in enumerate(positions[:HOURS]):
            ts = START + timedelta(hours=h)
            store.insert_position(
                mmsi=mmsi,
                ts=ts,
                lat=lat,
                lon=lon,
                sog=_jitter(sog, 0.5),
                cog=random.uniform(0, 360),
                heading=random.uniform(0, 360),
                nav_status="UNDER_WAY_USING_ENGINE",
                raw={"source": "synthetic", "vessel_type": vtype, "flag": flag, "name": name},
            )
            total_positions += 1

        print(f"  [ambient] {name} ({mmsi}): {len(positions[:HOURS])} positions in {subarea_key}")

    store.close()
    print(f"\nDone: {total_positions} AIS positions, {total_events} events inserted into {DB_PATH}")


if __name__ == "__main__":
    main()
