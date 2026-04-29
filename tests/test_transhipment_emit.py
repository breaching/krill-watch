"""Tests for the transhipment → incident payload helper (P3-T07)."""
from __future__ import annotations

from datetime import UTC, datetime

import pytest

from server.services.incident_emitter import transhipment_incident_payload


def test_below_threshold_returns_none() -> None:
    assert (
        transhipment_incident_payload(
            {
                "primary_vessel_slug": "v",
                "primary_vessel_name": "V",
                "score": 0.49,
                "encounter_ts": datetime(2026, 4, 28, 14, 0, tzinfo=UTC),
            }
        )
        is None
    )


def test_flagged_score_emits_suspicious() -> None:
    p = transhipment_incident_payload(
        {
            "primary_vessel_slug": "long_da_yu",
            "primary_vessel_name": "Long Da Yu",
            "primary_vessel_flag": "CN",
            "score": 0.62,
            "encounter_lat": -45.0,
            "encounter_lon": -50.0,
            "encounter_ts": datetime(2026, 3, 5, 10, 30, tzinfo=UTC),
            "partner_slug": "reefer_x",
            "partner_name": "Reefer X",
        }
    )
    assert p is not None
    assert p.event_type == "TRANSHIPMENT_DETECTED"
    assert p.severity == "SUSPICIOUS"
    assert p.score == pytest.approx(0.62)
    assert p.position_lat == -45.0
    assert p.details and p.details["partner_slug"] == "reefer_x"


def test_critical_score_emits_critical() -> None:
    p = transhipment_incident_payload(
        {
            "primary_vessel_slug": "v",
            "primary_vessel_name": "V",
            "score": 0.78,
            "encounter_ts": datetime(2026, 1, 1, tzinfo=UTC),
        }
    )
    assert p is not None
    assert p.severity == "CRITICAL"


def test_missing_vessel_returns_none() -> None:
    p = transhipment_incident_payload(
        {
            "score": 0.85,
            "encounter_ts": datetime(2026, 1, 1, tzinfo=UTC),
        }
    )
    assert p is None


def test_iso_string_ts_is_parsed() -> None:
    p = transhipment_incident_payload(
        {
            "primary_vessel_slug": "v",
            "primary_vessel_name": "V",
            "score": 0.6,
            "encounter_ts": "2026-04-28T14:00:00Z",
        }
    )
    assert p is not None
    assert p.detected_at == datetime(2026, 4, 28, 14, 0, tzinfo=UTC)


def test_default_sources_attached() -> None:
    p = transhipment_incident_payload(
        {
            "primary_vessel_slug": "v",
            "primary_vessel_name": "V",
            "score": 0.6,
            "encounter_ts": datetime(2026, 1, 1, tzinfo=UTC),
        }
    )
    assert p is not None
    urls = [s["url"] for s in (p.sources or [])]
    assert any("globalfishingwatch" in u for u in urls)
    assert any("aisstream" in u for u in urls)
