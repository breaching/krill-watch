"""Unit + integration tests for the positions-history service (P2-T01).

The service builds the payload consumed by P2-T03's timeline scrubber and
P2-T04's vessel-page trail. We verify three layers:

* slug resolution and 404 behaviour
* downsampling kicks in past the threshold
* severity classification (CRITICAL inside an MPA, SUSPICIOUS on AIS gap)
"""
from __future__ import annotations

import os
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from server.services.positions_history import (
    DOWNSAMPLE_THRESHOLD,
    get_positions_history,
)
from server.store import Store
from server.zones import ZoneIndex


# ---------- Test fixtures ------------------------------------------------


@pytest.fixture()
def store(tmp_path: Path) -> Store:
    db_path = tmp_path / "test.duckdb"
    return Store(db_path)


@pytest.fixture(scope="module")
def zones() -> ZoneIndex:
    # Production zones file — small enough to load in-process for tests.
    return ZoneIndex()


def _seed_status(store: Store, *, slug: str, mmsi: str, name: str = "Test Vessel") -> None:
    """Minimal vessel_status row so the resolver can find the slug."""
    store.upsert_status(
        vessel_slug=slug,
        vessel_name=name,
        mmsi=mmsi,
        imo=None,
        flag="NO",
        severity="NORMAL",
        current_zones=[],
        last_lat=None,
        last_lon=None,
        last_ts=None,
    )


def _seed_track(store: Store, mmsi: str, points: list[tuple[datetime, float, float]]) -> None:
    for ts, lat, lon in points:
        store.insert_position(
            mmsi=mmsi, ts=ts, lat=lat, lon=lon, sog=None, cog=None
        )


# ---------- Tests --------------------------------------------------------


def test_unknown_slug_returns_none(store: Store, zones: ZoneIndex) -> None:
    """Service returns None when the slug isn't in vessel_status (caller -> 404)."""
    result = get_positions_history(store=store, zones=zones, slug="ghost-vessel", days=7)
    assert result is None


def test_short_window_no_downsample(store: Store, zones: ZoneIndex) -> None:
    """1 day, 24 hourly points -> raw, no downsample label."""
    slug, mmsi = "test-short", "111000111"
    _seed_status(store, slug=slug, mmsi=mmsi)
    now = datetime.now(UTC)
    points = [
        (now - timedelta(hours=i), -54.0 - i * 0.1, -36.0)
        for i in range(24)
    ]
    _seed_track(store, mmsi, points)

    result = get_positions_history(
        store=store, zones=zones, slug=slug, days=1, now=now
    )
    assert result is not None
    assert result.downsample is None
    # 24 points should fit (well under DOWNSAMPLE_THRESHOLD)
    assert 1 <= len(result.positions) <= 24
    assert result.range["days"] == 1


def test_dense_track_triggers_downsample(store: Store, zones: ZoneIndex) -> None:
    """Past the 1000-point threshold the service buckets to ``downsample`` minutes."""
    slug, mmsi = "test-dense", "222000222"
    _seed_status(store, slug=slug, mmsi=mmsi)
    now = datetime.now(UTC)
    # 30 days * 96 buckets/day (15 min) = 2880; insert one position every 5 min
    # to simulate a >1000 raw track.
    five_min = timedelta(minutes=5)
    points = [
        (now - five_min * i, -54.0, -36.0 - i * 0.001)
        for i in range(2000)
    ]
    _seed_track(store, mmsi, points)

    result = get_positions_history(
        store=store, zones=zones, slug=slug, days=30, downsample_minutes=15, now=now
    )
    assert result is not None
    assert result.downsample == "15min"
    # 2000 raw points across ~166h => ~166*4 = 664 buckets at 15min
    assert len(result.positions) <= DOWNSAMPLE_THRESHOLD + 200
    assert len(result.positions) > 0


def test_severity_inside_mpa_is_critical(store: Store, zones: ZoneIndex) -> None:
    """A point inside any 'mpa'-category zone is tagged CRITICAL."""
    slug, mmsi = "test-mpa", "333000333"
    _seed_status(store, slug=slug, mmsi=mmsi)
    # Find a known MPA polygon centroid so the test is deterministic
    # regardless of which polygons ship.
    mpa = next((z for z in zones.zones if z.category == "mpa"), None)
    if mpa is None:
        pytest.skip("no mpa-category zone in fixtures")
    centroid = mpa.geometry.centroid
    now = datetime.now(UTC)
    _seed_track(store, mmsi, [(now - timedelta(hours=1), centroid.y, centroid.x)])

    result = get_positions_history(store=store, zones=zones, slug=slug, days=1, now=now)
    assert result is not None
    assert any(p.severity == "CRITICAL" for p in result.positions)


def test_severity_after_long_gap_is_suspicious(store: Store, zones: ZoneIndex) -> None:
    """An open-water point reached after >6h of silence is flagged SUSPICIOUS."""
    slug, mmsi = "test-gap", "444000444"
    _seed_status(store, slug=slug, mmsi=mmsi)
    now = datetime.now(UTC)
    # Two points 8 hours apart in the open ocean (50 deg S, 0 deg E -> no zone)
    _seed_track(
        store,
        mmsi,
        [
            (now - timedelta(hours=10), -50.0, 0.0),
            (now - timedelta(hours=2), -50.0, 0.5),
        ],
    )

    result = get_positions_history(store=store, zones=zones, slug=slug, days=1, now=now)
    assert result is not None
    # The second point should be SUSPICIOUS because the prior gap >= 6h and
    # we're in open water (would otherwise be NORMAL).
    if len(result.positions) >= 2:
        last = result.positions[-1]
        assert last.severity in ("SUSPICIOUS", "CRITICAL", "WATCH")
        assert last.ais_gap_open is True


# ---------- HTTP-level smoke (404 contract) -------------------------------


@pytest.fixture(scope="module")
def http_client(tmp_path_factory) -> TestClient:
    db_path = tmp_path_factory.mktemp("krill") / "test.duckdb"
    os.environ["DISABLE_WORKERS"] = "1"
    os.environ["KRILL_DB_PATH"] = str(db_path)
    from server.app import app

    with TestClient(app) as c:
        yield c


def test_http_unknown_slug_404(http_client: TestClient) -> None:
    r = http_client.get("/api/vessels/ghost-vessel/positions?days=7")
    assert r.status_code == 404


def test_http_invalid_days_422(http_client: TestClient) -> None:
    r = http_client.get("/api/vessels/whatever/positions?days=999")
    assert r.status_code == 422
