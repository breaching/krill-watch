"""Tests for the curated incident timeline.

The contract that matters: incidents must cite sources, fleet-wide entries
appear in every vessel's timeline, and the API surfaces both.
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from src.incidents import Incident, load_incidents


def test_real_incidents_file_loads_and_each_cites_sources() -> None:
    timeline = load_incidents(Path(__file__).resolve().parent.parent / "config/incidents.json")
    assert len(timeline.incidents) >= 1
    for inc in timeline.incidents:
        assert inc.source_urls, f"{inc.id} cites no source"
        for u in inc.source_urls:
            assert u.startswith("https://")


def test_for_slug_includes_fleet_wide_entries() -> None:
    timeline = load_incidents(Path(__file__).resolve().parent.parent / "config/incidents.json")
    names_for_specific = {i.id for i in timeline.for_slug("antarctic_sea")}
    fleet_wide_ids = {i.id for i in timeline.incidents if i.vessel_slug is None}
    assert fleet_wide_ids.issubset(names_for_specific), (
        "fleet-wide incidents must appear in every vessel's timeline"
    )


def test_incident_rejects_empty_sources() -> None:
    with pytest.raises(ValidationError):
        Incident(
            id="X",
            date="2026-01-01",
            incident_type="bycatch",
            title="t",
            summary="s",
            source_urls=[],
            confidence="LOW",
        )


def test_incident_rejects_non_http_source() -> None:
    with pytest.raises(ValidationError):
        Incident(
            id="X",
            date="2026-01-01",
            incident_type="bycatch",
            title="t",
            summary="s",
            source_urls=["not-a-url"],
            confidence="LOW",
        )


def test_load_incidents_missing_file_returns_empty(tmp_path: Path) -> None:
    timeline = load_incidents(tmp_path / "missing.json")
    assert timeline.incidents == []


def test_load_incidents_round_trip(tmp_path: Path) -> None:
    payload = {
        "metadata": {"source": "test", "last_updated": "2026-04-27"},
        "incidents": [
            {
                "id": "X",
                "date": "2026-01-01",
                "vessel_slug": "yong_li",
                "incident_type": "transshipment",
                "title": "t",
                "summary": "s",
                "source_urls": ["https://example.com/x"],
                "confidence": "MEDIUM",
            }
        ],
    }
    p = tmp_path / "incidents.json"
    p.write_text(json.dumps(payload), encoding="utf-8")
    timeline = load_incidents(p)
    assert len(timeline.incidents) == 1
    assert timeline.incidents[0].vessel_slug == "yong_li"
