"""Direct unit tests for the DuckDB Store layer.

Focus: schema versioning + migration idempotency. End-to-end CRUD is
already exercised by tests/test_api.py.
"""
from __future__ import annotations

from pathlib import Path

from server.store import CURRENT_SCHEMA_VERSION, Store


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
