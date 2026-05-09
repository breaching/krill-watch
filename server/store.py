"""DuckDB persistence layer for the krill-watch live dashboard.

Tables
------
``ais_positions``
    Append-only stream of AIS position reports. Written by the AISStream
    worker (see :mod:`server.workers`).

``vessel_events``
    Status-change log: ``ZONE_ENTERED``, ``ZONE_LEFT``, ``AIS_SEEN`` (first
    contact after gap), ``AIS_GAP_OPENED``. Each row is human-readable and
    drives the *Event log* tab in the frontend.

``vessel_status``
    One row per vessel — last known zone(s), severity, last position. Updated
    in-place by the worker so the API doesn't have to re-aggregate every poll.

``profiles_cache``
    Frozen JSON snapshot of the GFW-enriched OSINT profiles (one blob).
    Refreshed on a schedule (default every 6h) so the UI always responds
    instantly without ever making a call to GFW on the request path.
"""
from __future__ import annotations

import json
import logging
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import duckdb

logger = logging.getLogger(__name__)

DEFAULT_DB_PATH = Path("data/krill_watch.duckdb")

_SCHEMA = """
CREATE TABLE IF NOT EXISTS ais_positions (
    mmsi        VARCHAR NOT NULL,
    ts          TIMESTAMP NOT NULL,
    lat         DOUBLE,
    lon         DOUBLE,
    sog_knots   DOUBLE,
    cog_deg     DOUBLE,
    heading_deg DOUBLE,
    nav_status  VARCHAR,
    raw         JSON
);

CREATE INDEX IF NOT EXISTS idx_ais_mmsi_ts ON ais_positions (mmsi, ts);

CREATE SEQUENCE IF NOT EXISTS vessel_events_seq;

CREATE TABLE IF NOT EXISTS vessel_events (
    id           BIGINT DEFAULT nextval('vessel_events_seq'),
    vessel_slug  VARCHAR NOT NULL,
    vessel_name  VARCHAR,
    mmsi         VARCHAR,
    ts           TIMESTAMP NOT NULL,
    event_type   VARCHAR NOT NULL,
    zone_id      VARCHAR,
    zone_name    VARCHAR,
    severity     VARCHAR,
    lat          DOUBLE,
    lon          DOUBLE,
    payload      JSON
);

CREATE INDEX IF NOT EXISTS idx_vessel_events_slug_ts
    ON vessel_events (vessel_slug, ts);

CREATE TABLE IF NOT EXISTS vessel_status (
    vessel_slug  VARCHAR PRIMARY KEY,
    vessel_name  VARCHAR,
    mmsi         VARCHAR,
    imo          VARCHAR,
    flag         VARCHAR,
    severity     VARCHAR,
    current_zones VARCHAR,
    last_lat     DOUBLE,
    last_lon     DOUBLE,
    last_ts      TIMESTAMP,
    updated_at   TIMESTAMP
);

CREATE TABLE IF NOT EXISTS profiles_cache (
    snapshot_id  VARCHAR PRIMARY KEY,
    generated_at TIMESTAMP,
    payload      JSON
);

CREATE TABLE IF NOT EXISTS schema_meta (
    version     INTEGER PRIMARY KEY,
    applied_at  TIMESTAMP NOT NULL,
    description VARCHAR
);

-- v2: auto-detected incidents (P3-T01). Distinct from `vessel_events`
-- (raw worker log) and from `incidents` curated entries served by
-- /api/incidents — these rows back the public /incident/<slug> pages.
CREATE TABLE IF NOT EXISTS incidents_auto (
    slug          VARCHAR PRIMARY KEY,
    detected_at   TIMESTAMP NOT NULL,
    vessel_slug   VARCHAR NOT NULL,
    vessel_name   VARCHAR NOT NULL,
    vessel_flag   VARCHAR,
    event_type    VARCHAR NOT NULL,
    zone_code     VARCHAR,
    severity      VARCHAR NOT NULL,
    score         DOUBLE,
    position_lat  DOUBLE,
    position_lon  DOUBLE,
    details_json  VARCHAR,
    sources_json  VARCHAR,
    created_at    TIMESTAMP DEFAULT now(),
    revalidated_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_incidents_auto_detected_at
    ON incidents_auto(detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_auto_vessel
    ON incidents_auto(vessel_slug);

-- v3: public contributions (P3-T05). Submissions from the /contribuer
-- form. Photo blobs live on disk under data/contributions/<id>/; only
-- the relative path is stored here.
CREATE TABLE IF NOT EXISTS contributions (
    id              VARCHAR PRIMARY KEY,
    submitted_at    TIMESTAMP DEFAULT now(),
    contact_email   VARCHAR,
    contact_name    VARCHAR,
    category        VARCHAR NOT NULL,
    vessel_name     VARCHAR,
    vessel_imo      VARCHAR,
    vessel_mmsi     VARCHAR,
    observed_at     TIMESTAMP,
    observed_lat    DOUBLE,
    observed_lon    DOUBLE,
    description     VARCHAR NOT NULL,
    photo_path      VARCHAR,
    status          VARCHAR DEFAULT 'pending',
    reviewer_notes  VARCHAR
);
CREATE INDEX IF NOT EXISTS idx_contributions_submitted_at
    ON contributions(submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_contributions_status
    ON contributions(status);
"""

# Ordered list of (version, description, sql) tuples. v1 is the no-op baseline
# corresponding to the schema in _SCHEMA. Future migrations append here.
_MIGRATIONS: list[tuple[int, str, str]] = [
    (1, "baseline schema (ais_positions, vessel_events, vessel_status, profiles_cache)", ""),
    (2, "incidents_auto table (P3-T01 — auto-detected incident pages)", ""),
    (3, "contributions table (P3-T05 — public submissions)", ""),
    (4, "fix UTF-8 mojibake in incidents_auto.sources_json (em-dash, smart quotes)", ""),
]


def _fix_mojibake_in_sources(con: duckdb.DuckDBPyConnection) -> None:
    """Repair stored JSON that was once written through a CP1252 → UTF-8 path.

    Symptom: source titles like ``"CCAMLR â€" D1 MPA decision"`` instead of
    ``"CCAMLR — D1 MPA decision"``. Mechanism: bytes were UTF-8 (em-dash =
    0xE2 0x80 0x94), but somewhere along the line the round-trip went
    UTF-8 → bytes → CP1252-decode → UTF-8-encode, producing the mojibake.
    The fix is the inverse: latin-1 → bytes → UTF-8-decode. We only apply
    it when the result is valid UTF-8 *and* differs from the original, so
    rows that were already clean stay untouched.
    """

    def _try_repair(value: str) -> str | None:
        if not value:
            return None
        # Quick gate: at least one of the classic mojibake bigrams must
        # appear before we even attempt re-encoding.
        if not any(token in value for token in ("â€", "Ã", "Â")):
            return None
        try:
            repaired = value.encode("cp1252").decode("utf-8")
        except (UnicodeDecodeError, UnicodeEncodeError):
            return None
        return repaired if repaired != value else None

    rows = con.execute(
        "SELECT slug, sources_json FROM incidents_auto WHERE sources_json IS NOT NULL"
    ).fetchall()
    fixed = 0
    for slug, sources_json in rows:
        if not sources_json:
            continue
        try:
            sources = json.loads(sources_json)
        except json.JSONDecodeError:
            continue
        changed = False
        if isinstance(sources, list):
            for src in sources:
                if not isinstance(src, dict):
                    continue
                for key in ("title", "label"):
                    val = src.get(key)
                    if isinstance(val, str):
                        repaired = _try_repair(val)
                        if repaired is not None:
                            src[key] = repaired
                            changed = True
        if changed:
            con.execute(
                "UPDATE incidents_auto SET sources_json = ? WHERE slug = ?",
                (json.dumps(sources, ensure_ascii=False), slug),
            )
            fixed += 1
    if fixed:
        logger.info("mojibake fix: repaired %d incident source rows", fixed)


_MIGRATION_CALLBACKS: dict[int, Any] = {
    4: _fix_mojibake_in_sources,
}

CURRENT_SCHEMA_VERSION = _MIGRATIONS[-1][0]


def _row_to_incident_auto(row: Any) -> dict[str, Any]:
    """Translate a SELECT row from incidents_auto into a JSON-friendly dict."""
    details: Any = None
    sources: Any = None
    if row[11]:
        try:
            details = json.loads(row[11])
        except json.JSONDecodeError:
            details = None
    if row[12]:
        try:
            sources = json.loads(row[12])
        except json.JSONDecodeError:
            sources = None
    return {
        "slug": row[0],
        "detected_at": row[1].isoformat() if row[1] else None,
        "vessel_slug": row[2],
        "vessel_name": row[3],
        "vessel_flag": row[4],
        "event_type": row[5],
        "zone_code": row[6],
        "severity": row[7],
        "score": row[8],
        "position_lat": row[9],
        "position_lon": row[10],
        "details": details,
        "sources": sources,
        "created_at": row[13].isoformat() if row[13] else None,
        "revalidated_at": row[14].isoformat() if row[14] else None,
    }


class Store:
    """Thread-safe DuckDB wrapper for the dashboard service.

    DuckDB's process-level concurrency model is "single writer, many readers".
    We serialize writes through a mutex so background workers and request
    handlers can share one connection safely.
    """

    def __init__(self, db_path: str | Path = DEFAULT_DB_PATH) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._con = duckdb.connect(str(self.db_path))
        self._init_schema()
        self._apply_migrations()

    def _init_schema(self) -> None:
        with self._lock:
            self._con.execute(_SCHEMA)

    def _apply_migrations(self) -> None:
        """Apply any migrations newer than the recorded schema version.

        On a fresh DB this seeds the baseline (v1) marker. On an existing DB
        this is a no-op until a future migration is appended to _MIGRATIONS.
        """
        with self._lock:
            row = self._con.execute(
                "SELECT COALESCE(MAX(version), 0) FROM schema_meta"
            ).fetchone()
            current = row[0] if row else 0
            for version, description, sql in _MIGRATIONS:
                if version <= current:
                    continue
                if sql.strip():
                    self._con.execute(sql)
                # Hook for migrations whose work isn't expressible in DDL
                # (e.g. data backfills). Keyed off the version so each
                # callable runs at most once per DB.
                callback = _MIGRATION_CALLBACKS.get(version)
                if callback:
                    callback(self._con)
                self._con.execute(
                    "INSERT INTO schema_meta (version, applied_at, description) VALUES (?, ?, ?)",
                    (version, datetime.now(UTC), description),
                )
                logger.info("schema migrated to v%d (%s)", version, description)

    def schema_version(self) -> int:
        with self._lock:
            row = self._con.execute(
                "SELECT COALESCE(MAX(version), 0) FROM schema_meta"
            ).fetchone()
            return int(row[0]) if row and row[0] is not None else 0

    @contextmanager
    def cursor(self) -> Iterator[duckdb.DuckDBPyConnection]:
        """Yield the shared connection under the write lock."""
        with self._lock:
            yield self._con

    def close(self) -> None:
        with self._lock:
            self._con.close()

    # ----- AIS positions --------------------------------------------------

    def insert_position(
        self,
        *,
        mmsi: str,
        ts: datetime,
        lat: float | None,
        lon: float | None,
        sog: float | None = None,
        cog: float | None = None,
        heading: float | None = None,
        nav_status: str | None = None,
        raw: dict[str, Any] | None = None,
    ) -> None:
        with self._lock:
            self._con.execute(
                "INSERT INTO ais_positions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    mmsi,
                    ts,
                    lat,
                    lon,
                    sog,
                    cog,
                    heading,
                    nav_status,
                    json.dumps(raw, ensure_ascii=False) if raw else None,
                ),
            )

    def latest_positions(
        self, since: datetime | None = None, limit_per_vessel: int = 1
    ) -> list[dict[str, Any]]:
        """Return the most recent N positions per MMSI."""
        since = since or (datetime.now(UTC) - timedelta(hours=24))
        with self._lock:
            rows = self._con.execute(
                """
                SELECT mmsi, ts, lat, lon, sog_knots, cog_deg
                FROM (
                    SELECT *, row_number() OVER (PARTITION BY mmsi ORDER BY ts DESC) AS rn
                    FROM ais_positions
                    WHERE ts >= ?
                ) t
                WHERE rn <= ?
                ORDER BY mmsi, ts DESC
                """,
                (since, limit_per_vessel),
            ).fetchall()
        return [
            {
                "mmsi": r[0],
                "ts": r[1].isoformat() if r[1] else None,
                "lat": r[2],
                "lon": r[3],
                "sog_knots": r[4],
                "cog_deg": r[5],
            }
            for r in rows
        ]

    def newest_position_ts(self) -> datetime | None:
        """Return the timestamp of the most recent AIS position across all
        MMSIs, or ``None`` if the table is empty.

        Used by the AIS-quiet watchdog (``run_ais_watchdog``) to detect a
        silent feed and ping ops on Discord.
        """
        with self._lock:
            row = self._con.execute(
                "SELECT MAX(ts) FROM ais_positions"
            ).fetchone()
        if not row or row[0] is None:
            return None
        ts = row[0]
        if isinstance(ts, datetime):
            return ts if ts.tzinfo else ts.replace(tzinfo=UTC)
        return None

    def track(self, mmsi: str, since: datetime) -> list[dict[str, Any]]:
        """Return the AIS track for a single MMSI since ``since`` (open-ended)."""
        return self.track_range(mmsi, since, None)

    def track_range(
        self, mmsi: str, since: datetime, until: datetime | None
    ) -> list[dict[str, Any]]:
        """Return the AIS track for a single MMSI within an arbitrary window.

        ``until`` may be ``None`` (open-ended → current state).
        """
        with self._lock:
            if until is None:
                rows = self._con.execute(
                    """
                    SELECT ts, lat, lon, sog_knots, cog_deg
                    FROM ais_positions
                    WHERE mmsi = ? AND ts >= ?
                    ORDER BY ts ASC
                    """,
                    (mmsi, since),
                ).fetchall()
            else:
                rows = self._con.execute(
                    """
                    SELECT ts, lat, lon, sog_knots, cog_deg
                    FROM ais_positions
                    WHERE mmsi = ? AND ts >= ? AND ts <= ?
                    ORDER BY ts ASC
                    """,
                    (mmsi, since, until),
                ).fetchall()
        return [
            {
                "ts": r[0].isoformat() if r[0] else None,
                "lat": r[1],
                "lon": r[2],
                "sog_knots": r[3],
                "cog_deg": r[4],
            }
            for r in rows
        ]

    # ----- Events ---------------------------------------------------------

    def insert_event(
        self,
        *,
        vessel_slug: str,
        vessel_name: str | None,
        mmsi: str | None,
        ts: datetime,
        event_type: str,
        zone_id: str | None = None,
        zone_name: str | None = None,
        severity: str | None = None,
        lat: float | None = None,
        lon: float | None = None,
        payload: dict[str, Any] | None = None,
    ) -> None:
        with self._lock:
            self._con.execute(
                """
                INSERT INTO vessel_events
                  (vessel_slug, vessel_name, mmsi, ts, event_type, zone_id, zone_name,
                   severity, lat, lon, payload)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    vessel_slug,
                    vessel_name,
                    mmsi,
                    ts,
                    event_type,
                    zone_id,
                    zone_name,
                    severity,
                    lat,
                    lon,
                    json.dumps(payload, ensure_ascii=False) if payload else None,
                ),
            )

    def recent_events(
        self,
        *,
        vessel_slug: str | None = None,
        event_type: str | None = None,
        limit: int = 200,
        offset: int = 0,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        if vessel_slug:
            clauses.append("vessel_slug = ?")
            params.append(vessel_slug)
        if event_type:
            clauses.append("event_type = ?")
            params.append(event_type)
        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        params.extend([limit, offset])
        with self._lock:
            rows = self._con.execute(
                f"""
                SELECT id, vessel_slug, vessel_name, mmsi, ts, event_type, zone_id,
                       zone_name, severity, lat, lon, payload
                FROM vessel_events
                {where}
                ORDER BY ts DESC
                LIMIT ? OFFSET ?
                """,
                params,
            ).fetchall()
        out: list[dict[str, Any]] = []
        for r in rows:
            out.append({
                "id": r[0],
                "vessel_slug": r[1],
                "vessel_name": r[2],
                "mmsi": r[3],
                "ts": r[4].isoformat() if r[4] else None,
                "event_type": r[5],
                "zone_id": r[6],
                "zone_name": r[7],
                "severity": r[8],
                "lat": r[9],
                "lon": r[10],
                "payload": json.loads(r[11]) if r[11] else None,
            })
        return out

    def count_events(
        self,
        *,
        vessel_slug: str | None = None,
        event_type: str | None = None,
    ) -> int:
        """Total event count under the same filters as ``recent_events``.

        Cheap aggregate (DuckDB indexes on ``vessel_slug`` and ``ts``); used
        by the paginating ``/api/events`` endpoint to surface ``has_more``.
        """
        clauses: list[str] = []
        params: list[Any] = []
        if vessel_slug:
            clauses.append("vessel_slug = ?")
            params.append(vessel_slug)
        if event_type:
            clauses.append("event_type = ?")
            params.append(event_type)
        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        with self._lock:
            row = self._con.execute(
                f"SELECT COUNT(*) FROM vessel_events {where}",
                params,
            ).fetchone()
        return int(row[0]) if row else 0

    # ----- Status snapshot ------------------------------------------------

    def upsert_status(
        self,
        *,
        vessel_slug: str,
        vessel_name: str | None,
        mmsi: str | None,
        imo: str | None,
        flag: str | None,
        severity: str,
        current_zones: list[str],
        last_lat: float | None,
        last_lon: float | None,
        last_ts: datetime | None,
    ) -> None:
        with self._lock:
            self._con.execute(
                """
                INSERT INTO vessel_status
                  (vessel_slug, vessel_name, mmsi, imo, flag, severity,
                   current_zones, last_lat, last_lon, last_ts, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (vessel_slug) DO UPDATE SET
                    vessel_name   = excluded.vessel_name,
                    mmsi          = excluded.mmsi,
                    imo           = excluded.imo,
                    flag          = excluded.flag,
                    severity      = excluded.severity,
                    current_zones = excluded.current_zones,
                    last_lat      = excluded.last_lat,
                    last_lon      = excluded.last_lon,
                    last_ts       = excluded.last_ts,
                    updated_at    = excluded.updated_at
                """,
                (
                    vessel_slug,
                    vessel_name,
                    mmsi,
                    imo,
                    flag,
                    severity,
                    ",".join(current_zones) if current_zones else None,
                    last_lat,
                    last_lon,
                    last_ts,
                    datetime.now(UTC),
                ),
            )

    def all_status(self) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._con.execute(
                """
                SELECT vessel_slug, vessel_name, mmsi, imo, flag, severity,
                       current_zones, last_lat, last_lon, last_ts, updated_at
                FROM vessel_status
                """
            ).fetchall()
        return [
            {
                "vessel_slug": r[0],
                "vessel_name": r[1],
                "mmsi": r[2],
                "imo": r[3],
                "flag": r[4],
                "severity": r[5],
                "current_zones": (r[6].split(",") if r[6] else []),
                "last_lat": r[7],
                "last_lon": r[8],
                "last_ts": r[9].isoformat() if r[9] else None,
                "updated_at": r[10].isoformat() if r[10] else None,
            }
            for r in rows
        ]

    def get_status(self, vessel_slug: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._con.execute(
                """
                SELECT vessel_slug, vessel_name, mmsi, imo, flag, severity,
                       current_zones, last_lat, last_lon, last_ts, updated_at
                FROM vessel_status WHERE vessel_slug = ?
                """,
                (vessel_slug,),
            ).fetchone()
        if not row:
            return None
        return {
            "vessel_slug": row[0],
            "vessel_name": row[1],
            "mmsi": row[2],
            "imo": row[3],
            "flag": row[4],
            "severity": row[5],
            "current_zones": (row[6].split(",") if row[6] else []),
            "last_lat": row[7],
            "last_lon": row[8],
            "last_ts": row[9].isoformat() if row[9] else None,
            "updated_at": row[10].isoformat() if row[10] else None,
        }

    # ----- Profiles cache -------------------------------------------------

    def save_profiles(self, profiles: list[dict[str, Any]]) -> None:
        payload = {"profiles": profiles}
        with self._lock:
            self._con.execute(
                """
                INSERT INTO profiles_cache (snapshot_id, generated_at, payload)
                VALUES ('current', ?, ?)
                ON CONFLICT (snapshot_id) DO UPDATE SET
                    generated_at = excluded.generated_at,
                    payload      = excluded.payload
                """,
                (datetime.now(UTC), json.dumps(payload, ensure_ascii=False)),
            )

    def load_profiles(self) -> tuple[datetime | None, list[dict[str, Any]]]:
        with self._lock:
            row = self._con.execute(
                "SELECT generated_at, payload FROM profiles_cache WHERE snapshot_id = 'current'"
            ).fetchone()
        if not row:
            return None, []
        gen_at, payload = row
        try:
            data = json.loads(payload) if isinstance(payload, str) else payload
        except json.JSONDecodeError:
            return gen_at, []
        return gen_at, data.get("profiles", [])

    # ----- Auto-detected incidents (P3-T01) ------------------------------

    def upsert_incident_auto(
        self,
        *,
        slug: str,
        detected_at: datetime,
        vessel_slug: str,
        vessel_name: str,
        vessel_flag: str | None,
        event_type: str,
        zone_code: str | None,
        severity: str,
        score: float | None = None,
        position_lat: float | None = None,
        position_lon: float | None = None,
        details: dict[str, Any] | None = None,
        sources: list[Any] | None = None,
    ) -> None:
        with self._lock:
            self._con.execute(
                """
                INSERT INTO incidents_auto
                  (slug, detected_at, vessel_slug, vessel_name, vessel_flag,
                   event_type, zone_code, severity, score,
                   position_lat, position_lon, details_json, sources_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (slug) DO UPDATE SET
                    detected_at  = excluded.detected_at,
                    vessel_slug  = excluded.vessel_slug,
                    vessel_name  = excluded.vessel_name,
                    vessel_flag  = excluded.vessel_flag,
                    event_type   = excluded.event_type,
                    zone_code    = excluded.zone_code,
                    severity     = excluded.severity,
                    score        = excluded.score,
                    position_lat = excluded.position_lat,
                    position_lon = excluded.position_lon,
                    details_json = excluded.details_json,
                    sources_json = excluded.sources_json
                """,
                (
                    slug,
                    detected_at,
                    vessel_slug,
                    vessel_name,
                    vessel_flag,
                    event_type,
                    zone_code,
                    severity,
                    score,
                    position_lat,
                    position_lon,
                    json.dumps(details, ensure_ascii=False) if details else None,
                    json.dumps(sources, ensure_ascii=False) if sources else None,
                ),
            )

    def mark_incident_revalidated(self, slug: str) -> None:
        with self._lock:
            self._con.execute(
                "UPDATE incidents_auto SET revalidated_at = ? WHERE slug = ?",
                (datetime.now(UTC), slug),
            )

    def get_incident_auto(self, slug: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._con.execute(
                """
                SELECT slug, detected_at, vessel_slug, vessel_name, vessel_flag,
                       event_type, zone_code, severity, score,
                       position_lat, position_lon, details_json, sources_json,
                       created_at, revalidated_at
                FROM incidents_auto WHERE slug = ?
                """,
                (slug,),
            ).fetchone()
        return _row_to_incident_auto(row) if row else None

    def list_incidents_auto(
        self,
        *,
        vessel: str | None = None,
        since: datetime | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        if vessel:
            clauses.append("vessel_slug = ?")
            params.append(vessel)
        if since:
            clauses.append("detected_at >= ?")
            params.append(since)
        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        params.append(limit)
        with self._lock:
            rows = self._con.execute(
                f"""
                SELECT slug, detected_at, vessel_slug, vessel_name, vessel_flag,
                       event_type, zone_code, severity, score,
                       position_lat, position_lon, details_json, sources_json,
                       created_at, revalidated_at
                FROM incidents_auto
                {where}
                ORDER BY detected_at DESC
                LIMIT ?
                """,
                params,
            ).fetchall()
        return [_row_to_incident_auto(r) for r in rows]

    # ----- Public contributions (P3-T05) ---------------------------------

    def insert_contribution(
        self,
        *,
        contribution_id: str,
        category: str,
        description: str,
        contact_email: str | None = None,
        contact_name: str | None = None,
        vessel_name: str | None = None,
        vessel_imo: str | None = None,
        vessel_mmsi: str | None = None,
        observed_at: datetime | None = None,
        observed_lat: float | None = None,
        observed_lon: float | None = None,
        photo_path: str | None = None,
    ) -> None:
        with self._lock:
            self._con.execute(
                """
                INSERT INTO contributions
                  (id, category, description, contact_email, contact_name,
                   vessel_name, vessel_imo, vessel_mmsi, observed_at,
                   observed_lat, observed_lon, photo_path)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    contribution_id,
                    category,
                    description,
                    contact_email,
                    contact_name,
                    vessel_name,
                    vessel_imo,
                    vessel_mmsi,
                    observed_at,
                    observed_lat,
                    observed_lon,
                    photo_path,
                ),
            )

    def get_contribution(self, contribution_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._con.execute(
                """
                SELECT id, submitted_at, contact_email, contact_name, category,
                       vessel_name, vessel_imo, vessel_mmsi, observed_at,
                       observed_lat, observed_lon, description, photo_path,
                       status, reviewer_notes
                FROM contributions WHERE id = ?
                """,
                (contribution_id,),
            ).fetchone()
        if not row:
            return None
        return {
            "id": row[0],
            "submitted_at": row[1].isoformat() if row[1] else None,
            "contact_email": row[2],
            "contact_name": row[3],
            "category": row[4],
            "vessel_name": row[5],
            "vessel_imo": row[6],
            "vessel_mmsi": row[7],
            "observed_at": row[8].isoformat() if row[8] else None,
            "observed_lat": row[9],
            "observed_lon": row[10],
            "description": row[11],
            "photo_path": row[12],
            "status": row[13],
            "reviewer_notes": row[14],
        }

    def list_contributions(
        self,
        *,
        status: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        if status:
            clauses.append("status = ?")
            params.append(status)
        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        params.append(limit)
        with self._lock:
            rows = self._con.execute(
                f"""
                SELECT id, submitted_at, contact_email, contact_name, category,
                       vessel_name, vessel_imo, vessel_mmsi, observed_at,
                       observed_lat, observed_lon, description, photo_path,
                       status, reviewer_notes
                FROM contributions
                {where}
                ORDER BY submitted_at DESC
                LIMIT ?
                """,
                params,
            ).fetchall()
        return [
            {
                "id": r[0],
                "submitted_at": r[1].isoformat() if r[1] else None,
                "contact_email": r[2],
                "contact_name": r[3],
                "category": r[4],
                "vessel_name": r[5],
                "vessel_imo": r[6],
                "vessel_mmsi": r[7],
                "observed_at": r[8].isoformat() if r[8] else None,
                "observed_lat": r[9],
                "observed_lon": r[10],
                "description": r[11],
                "photo_path": r[12],
                "status": r[13],
                "reviewer_notes": r[14],
            }
            for r in rows
        ]

