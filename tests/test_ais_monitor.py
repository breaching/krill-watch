"""Unit tests for the AIS gap classifier."""
from __future__ import annotations

from datetime import datetime, timezone

import pytest

from src.ais_monitor import analyse_gaps


def _ev(start: str, end: str, lat: float, lon: float) -> dict:
    """Build a GFW v3-shaped event payload for tests."""
    return {
        "start": start,
        "end": end,
        "position": {"lat": lat, "lon": lon},
    }


@pytest.fixture
def zones_path() -> str:
    return "config/ccamlr_areas.geojson"


def test_short_gap_is_normal(zones_path):
    """A 2h gap in the open Pacific should classify as NORMAL."""
    events = [_ev("2026-04-01T00:00:00Z", "2026-04-01T02:00:00Z", lat=10.0, lon=-150.0)]
    alerts = analyse_gaps(events, vessel_name="X", zones_path=zones_path)
    assert len(alerts) == 1
    assert alerts[0].severity == "NORMAL"


def test_long_gap_in_southern_ocean_is_suspicious(zones_path):
    """A 12h gap inside the Southern Ocean envelope is SUSPICIOUS."""
    events = [_ev("2026-04-01T00:00:00Z", "2026-04-01T12:00:00Z", lat=-60.0, lon=-55.0)]
    alerts = analyse_gaps(events, vessel_name="X", zones_path=zones_path)
    assert alerts[0].severity == "SUSPICIOUS"


def test_long_gap_in_mpa_is_critical(zones_path):
    """A 30h gap inside the South Orkney MPA polygon is CRITICAL."""
    # MPA-SOISS roughly spans lon -46..-39, lat -61.3..-59.5
    # → pick a point clearly inside both the polygon and the Southern Ocean.
    events = [_ev("2026-04-01T00:00:00Z", "2026-04-02T06:00:00Z", lat=-60.5, lon=-43.0)]
    alerts = analyse_gaps(events, vessel_name="X", zones_path=zones_path)
    assert alerts[0].severity == "CRITICAL"
    assert "mpa" in alerts[0].zones_entered


def test_alerts_are_sorted_newest_first(zones_path):
    """Multiple events should be returned newest-first."""
    events = [
        _ev("2026-01-01T00:00:00Z", "2026-01-01T08:00:00Z", lat=-60.0, lon=-55.0),
        _ev("2026-04-01T00:00:00Z", "2026-04-01T08:00:00Z", lat=-60.0, lon=-55.0),
        _ev("2026-02-01T00:00:00Z", "2026-02-01T08:00:00Z", lat=-60.0, lon=-55.0),
    ]
    alerts = analyse_gaps(events, vessel_name="X", zones_path=zones_path)
    months = [a.start.month for a in alerts]
    assert months == sorted(months, reverse=True)


def test_missing_timestamps_are_skipped(zones_path):
    """Events without parseable timestamps should be dropped, not crash."""
    events = [{}, _ev("2026-04-01T00:00:00Z", "2026-04-01T08:00:00Z", lat=-60.0, lon=-55.0)]
    alerts = analyse_gaps(events, vessel_name="X", zones_path=zones_path)
    assert len(alerts) == 1
