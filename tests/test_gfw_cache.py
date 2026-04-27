"""Tests for the GFW cache freshness helpers.

The hard ceiling on cache-only mode is critical: without it, a deploy without
``GFW_API_KEY`` would happily serve year-old responses as if they were live.
"""
from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from src.gfw_client import CACHE_ONLY_MAX_AGE, GFWClient, cache_status


def _write_blob(path: Path, age: timedelta) -> None:
    cached_at = (datetime.now(UTC) - age).isoformat()
    path.write_text(
        json.dumps({"_cached_at": cached_at, "data": {"entries": [1, 2, 3]}}),
        encoding="utf-8",
    )


def test_cache_only_refuses_stale_beyond_ceiling(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.delenv("GFW_API_KEY", raising=False)
    cache_dir = tmp_path / "cache"
    cache_dir.mkdir()
    client = GFWClient(api_key=None, cache_dir=cache_dir)
    key = client._cache_key("/events", {"x": 1})
    _write_blob(key, CACHE_ONLY_MAX_AGE + timedelta(hours=1))

    assert client._read_cache(key) is None


def test_cache_only_serves_fresh_cache(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.delenv("GFW_API_KEY", raising=False)
    cache_dir = tmp_path / "cache"
    cache_dir.mkdir()
    client = GFWClient(api_key=None, cache_dir=cache_dir)
    key = client._cache_key("/events", {"x": 1})
    _write_blob(key, timedelta(hours=1))

    data = client._read_cache(key)
    assert data == {"entries": [1, 2, 3]}


def test_cache_status_reports_no_key_and_counts(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.delenv("GFW_API_KEY", raising=False)
    cache_dir = tmp_path / "cache"
    cache_dir.mkdir()
    _write_blob(cache_dir / "fresh.json", timedelta(hours=1))
    _write_blob(cache_dir / "stale.json", CACHE_ONLY_MAX_AGE + timedelta(days=1))

    s = cache_status(cache_dir)
    assert s["has_api_key"] is False
    assert s["cache_only_mode"] is True
    assert s["entries"] == 2
    assert s["stale_entries"] == 1
    assert s["ceiling_seconds"] == int(CACHE_ONLY_MAX_AGE.total_seconds())


def test_cache_status_handles_missing_dir(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("GFW_API_KEY", "fake")
    s = cache_status(tmp_path / "does-not-exist")
    assert s["has_api_key"] is True
    assert s["entries"] == 0
    assert s["oldest_age_seconds"] is None


@pytest.mark.parametrize("age_hours,expect_hit", [(0.1, True), (5.0, False)])
def test_online_mode_still_respects_ttl(
    tmp_path: Path, age_hours: float, expect_hit: bool
) -> None:
    cache_dir = tmp_path / "cache"
    cache_dir.mkdir()
    client = GFWClient(api_key="fake", cache_dir=cache_dir, cache_ttl_seconds=3600)
    key = client._cache_key("/events", {"x": 1})
    _write_blob(key, timedelta(hours=age_hours))

    got = client._read_cache(key)
    if expect_hit:
        assert got == {"entries": [1, 2, 3]}
    else:
        assert got is None
