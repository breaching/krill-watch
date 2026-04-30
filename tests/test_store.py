"""Direct unit tests for the DuckDB Store layer.

Focus: schema versioning + migration idempotency. End-to-end CRUD is
already exercised by tests/test_api.py.
"""
from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import duckdb

from server.store import CURRENT_SCHEMA_VERSION, Store, _fix_mojibake_in_sources


def test_fresh_db_records_baseline_version(tmp_path: Path) -> None:
    db = tmp_path / "fresh.duckdb"
    store = Store(db)
    try:
        assert store.schema_version() == CURRENT_SCHEMA_VERSION
    finally:
        store.close()


def test_reopening_db_does_not_double_apply(tmp_path: Path) -> None:
    db = tmp_path / "reopen.duckdb"
    s1 = Store(db)
    s1.close()
    s2 = Store(db)
    try:
        # Same version, exactly one row per applied migration.
        assert s2.schema_version() == CURRENT_SCHEMA_VERSION
        with s2.cursor() as cur:
            count = cur.execute("SELECT COUNT(*) FROM schema_meta").fetchone()[0]
        assert count == CURRENT_SCHEMA_VERSION
    finally:
        s2.close()


def _seed_incident(con: duckdb.DuckDBPyConnection, slug: str, sources: list[dict]) -> None:
    con.execute(
        "INSERT INTO incidents_auto (slug, detected_at, vessel_slug, vessel_name, event_type, severity, sources_json) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            slug,
            datetime.now(UTC),
            "test-vessel",
            "Test Vessel",
            "ZONE_ENTERED",
            "CRITICAL",
            json.dumps(sources, ensure_ascii=False),
        ),
    )


def test_mojibake_repair_fixes_emdash_titles(tmp_path: Path) -> None:
    """The v4 callback re-encodes UTF-8 → CP1252 → UTF-8 mojibake in stored
    incident-source titles. Em-dash is the canonical case the audit caught
    in production."""
    db = tmp_path / "mojibake.duckdb"
    store = Store(db)
    try:
        with store.cursor() as con:
            _seed_incident(
                con,
                "broken",
                [
                    {"url": "https://x.test/a", "title": "CCAMLR â€” D1 MPA decision"},
                    {"url": "https://x.test/b", "title": "Already clean — em-dash"},
                ],
            )
            # Run the migration callback directly to exercise it on a row
            # that was inserted *after* the v4 marker landed.
            _fix_mojibake_in_sources(con)
            row = con.execute(
                "SELECT sources_json FROM incidents_auto WHERE slug = ?", ("broken",)
            ).fetchone()
        assert row is not None
        sources = json.loads(row[0])
        # The mojibake'd em-dash is repaired to U+2014.
        assert sources[0]["title"] == "CCAMLR — D1 MPA decision"
        # Already-clean rows are left untouched.
        assert sources[1]["title"] == "Already clean — em-dash"
    finally:
        store.close()


def test_mojibake_repair_is_a_noop_on_clean_data(tmp_path: Path) -> None:
    """No row should be written when nothing matches the mojibake gate —
    important so the migration is idempotent and doesn't double-encode."""
    db = tmp_path / "clean.duckdb"
    store = Store(db)
    try:
        with store.cursor() as con:
            _seed_incident(
                con,
                "ok",
                [{"url": "https://x.test/a", "title": "CCAMLR — D1 MPA decision"}],
            )
            before = con.execute(
                "SELECT sources_json FROM incidents_auto WHERE slug = 'ok'"
            ).fetchone()
            _fix_mojibake_in_sources(con)
            after = con.execute(
                "SELECT sources_json FROM incidents_auto WHERE slug = 'ok'"
            ).fetchone()
        assert before == after
    finally:
        store.close()
