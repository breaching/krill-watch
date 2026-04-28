"""Insert synthetic AIS data so screenshots are non-empty.

~3 fleet vessels with 24 h of positions in CCAMLR Subarea 48.1
+ 2 vessel_events (zone entry + severity change).

Run from repo root:  python scripts/seed_for_screenshots.py
"""
from __future__ import annotations

import json
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

# Add repo root to path so we can import server.store
sys.path.insert(0, str(Path(__file__).parent.parent))

from server.store import Store, DEFAULT_DB_PATH

VESSELS = [
    {
        "slug": "antarctic_endurance",
        "name": "Antarctic Endurance",
        "mmsi": "257400000",
        "imo": "9827891",
        "flag": "NOR",
        "operator": "Aker BioMarine",
        "severity": "CRITICAL",
        # Subarea 48.1 — near South Georgia
        "lat_start": -54.2,
        "lon_start": -37.1,
        "lat_drift": 0.005,
        "lon_drift": 0.008,
    },
    {
        "slug": "antarctic_sea",
        "name": "Antarctic Sea",
        "mmsi": "257401000",
        "imo": "9827893",
        "flag": "NOR",
        "operator": "Aker BioMarine",
        "severity": "SUSPICIOUS",
        "lat_start": -54.8,
        "lon_start": -36.4,
        "lat_drift": -0.003,
        "lon_drift": 0.006,
    },
    {
        "slug": "saga_sea",
        "name": "Saga Sea",
        "mmsi": "257040000",
        "imo": "9074455",
        "flag": "NOR",
        "operator": "Aker BioMarine",
        "severity": "WATCH",
        "lat_start": -55.1,
        "lon_start": -38.2,
        "lat_drift": 0.004,
        "lon_drift": -0.005,
    },
]

HOURS = 24
STEP_MINUTES = 30


def main() -> None:
    db_path = DEFAULT_DB_PATH
    db_path.parent.mkdir(parents=True, exist_ok=True)
    store = Store(db_path)

    now = datetime.now(UTC).replace(second=0, microsecond=0)
    start_ts = now - timedelta(hours=HOURS)

    inserted_positions = 0

    with store._lock:
        conn = store._con

        for v in VESSELS:
            slug = v["slug"]
            mmsi = v["mmsi"]
            lat = v["lat_start"]
            lon = v["lon_start"]

            steps = HOURS * 60 // STEP_MINUTES
            for i in range(steps + 1):
                ts = start_ts + timedelta(minutes=i * STEP_MINUTES)
                conn.execute(
                    """
                    INSERT INTO ais_positions
                        (mmsi, ts, lat, lon, sog_knots, cog_deg, heading_deg, nav_status, raw)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    [
                        mmsi,
                        ts,
                        lat + v["lat_drift"] * i,
                        lon + v["lon_drift"] * i,
                        8.5,
                        45.0,
                        45,
                        "under_way_using_engine",
                        json.dumps({"synthetic": True}),
                    ],
                )
                inserted_positions += 1

            last_lat = lat + v["lat_drift"] * steps
            last_lon = lon + v["lon_drift"] * steps

            # Upsert vessel_status
            conn.execute(
                """
                INSERT INTO vessel_status
                    (vessel_slug, vessel_name, mmsi, imo, flag, severity,
                     current_zones, last_lat, last_lon, last_ts, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (vessel_slug) DO UPDATE SET
                    vessel_name = excluded.vessel_name,
                    mmsi = excluded.mmsi,
                    severity = excluded.severity,
                    current_zones = excluded.current_zones,
                    last_lat = excluded.last_lat,
                    last_lon = excluded.last_lon,
                    last_ts = excluded.last_ts,
                    updated_at = excluded.updated_at
                """,
                [
                    slug,
                    v["name"],
                    mmsi,
                    v["imo"],
                    v["flag"],
                    v["severity"],
                    "CCAMLR-48.1",
                    last_lat,
                    last_lon,
                    now,
                    now,
                ],
            )

        # 2 synthetic vessel_events
        conn.execute(
            """
            INSERT INTO vessel_events
                (vessel_slug, vessel_name, mmsi, ts, event_type,
                 zone_id, zone_name, severity, lat, lon, payload)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                "antarctic_endurance",
                "Antarctic Endurance",
                "257400000",
                now - timedelta(hours=12),
                "ZONE_ENTERED",
                "48.1",
                "CCAMLR Subarea 48.1",
                "CRITICAL",
                -54.2,
                -37.1,
                json.dumps({"source": "synthetic"}),
            ],
        )

        conn.execute(
            """
            INSERT INTO vessel_events
                (vessel_slug, vessel_name, mmsi, ts, event_type,
                 zone_id, zone_name, severity, lat, lon, payload)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                "antarctic_endurance",
                "Antarctic Endurance",
                "257400000",
                now - timedelta(hours=6),
                "SEVERITY_CHANGED",
                "",
                "",
                "CRITICAL",
                -54.3,
                -37.0,
                json.dumps({"from": "SUSPICIOUS", "to": "CRITICAL", "source": "synthetic"}),
            ],
        )

    total_pos = conn.execute("SELECT COUNT(*) FROM ais_positions").fetchone()[0]
    total_evt = conn.execute("SELECT COUNT(*) FROM vessel_events").fetchone()[0]
    total_status = conn.execute("SELECT COUNT(*) FROM vessel_status").fetchone()[0]

    print(f"Seed complete:")
    print(f"  ais_positions : {total_pos} rows ({inserted_positions} inserted)")
    print(f"  vessel_events : {total_evt} rows")
    print(f"  vessel_status : {total_status} rows")
    print(f"  DB: {db_path}")


if __name__ == "__main__":
    main()
