"""Tests for src/transhipment_detector.py — the multi-signal scorer.

Each test case is documented in calibration.md. Together they pin down the
behaviour of the v0.4.2 calibration so future weight changes break the build
explicitly.
"""
from __future__ import annotations

import json
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from src.transhipment_detector import (
    CALIBRATION_VERSION,
    SCORE_CAP,
    TIER_CRITICAL,
    TIER_FLAGGED,
    ScoredEncounter,
    Signal,
    TranshipmentDetector,
    VesselRef,
    partition_by_section,
    summarise,
)
from src.transhipment_report import render_transhipment_review

FIXTURE_PATH = Path(__file__).parent / "fixtures" / "gfw_encounters_sample.json"


# ----- Fixtures -------------------------------------------------------------


@pytest.fixture(scope="module")
def events() -> dict[str, dict]:
    with FIXTURE_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)["events"]


@pytest.fixture
def detector():
    """Real detector wired against repo config files. Uses ZoneIndex for CCAMLR polygons."""
    from server.zones import ZoneIndex
    return TranshipmentDetector(zones=ZoneIndex())


@pytest.fixture
def detector_with_authorized_reefers(tmp_path):
    """Detector variant where Tukuma Arctica + Antarctic Provider are on the auth list.

    Used to confirm that — once the CM 10-09 list is populated — the
    reefer_not_authorized signal stops triggering for legitimate reefers.
    """
    from server.zones import ZoneIndex

    auth = tmp_path / "auth_reefers.json"
    auth.write_text(
        json.dumps({
            "metadata": {"fetched": "2026-04-28"},
            "reefers": [
                {"name": "Tukuma Arctica", "imo": "9822867"},
                {"name": "Antarctic Provider", "imo": "9999000"},
            ],
        }),
        encoding="utf-8",
    )
    return TranshipmentDetector(zones=ZoneIndex(), auth_reefers_path=auth)


def _vessel_a_imo(imo: str, **kwargs) -> VesselRef:
    return VesselRef(name=kwargs.get("name", "Vessel A"), imo=imo, flag=kwargs.get("flag"))


# ----- Filter behaviour -----------------------------------------------------


def test_filter_outside_convention_area(detector, events):
    """An encounter at lat 30°N is excluded from the output entirely."""
    result = detector.score_event(
        events["outside_convention_area"],
        vessel_a=_vessel_a_imo("1234567", name="Tropical Trawler"),
    )
    assert result is None, "encounters outside CCAMLR Convention Area must be filtered"


def test_filter_short_encounter(detector, events):
    """Encounters shorter than 2 h are filtered (defensive — GFW already filters)."""
    result = detector.score_event(
        events["short_encounter"],
        vessel_a=_vessel_a_imo("9827891", name="Antarctic Endurance"),
    )
    assert result is None, "encounters under 2 h must be filtered"


# ----- Signal-by-signal -----------------------------------------------------


def test_aker_intra_fleet_under_stub_state(detector, events):
    """Aker × Aker — in stub state, score is 0.40 (auth list empty + auth zones empty).

    The two structural signals (reefer_not_authorized, outside_authorized_zone)
    fire by default. The note about intra-fleet logistics MUST be present.
    Once the CM 10-09 auth list is populated, this test should be revised
    (see test_aker_intra_fleet_with_authorized_list below).
    """
    result = detector.score_event(
        events["aker_intra_fleet"],
        vessel_a=_vessel_a_imo("9827891", name="Antarctic Endurance", flag="NOR"),
    )
    assert result is not None
    assert result.tier in ("NORMAL", "FLAGGED")  # 0.40 in stub, < FLAGGED
    assert result.is_krill_priority is True
    assert "aker-biomarine" in result.krill_operator_ids
    triggered_ids = {s.id for s in result.signals if s.triggered}
    assert "iuu_or_sanctioned" not in triggered_ids
    assert "ais_gap" not in triggered_ids
    assert any("intra-fleet" in n for n in result.notes), result.notes


def test_aker_intra_fleet_with_authorized_list(detector_with_authorized_reefers, events):
    """When CM 10-09 list is populated, Aker × Aker scores ~0.15 (only outside_zone)."""
    result = detector_with_authorized_reefers.score_event(
        events["aker_intra_fleet"],
        vessel_a=_vessel_a_imo("9827891", name="Antarctic Endurance", flag="NOR"),
    )
    assert result is not None
    assert result.tier == "NORMAL"
    triggered_ids = {s.id for s in result.signals if s.triggered}
    assert "reefer_not_authorized" not in triggered_ids
    assert result.score < TIER_FLAGGED


def test_cobija_iuu_critical(detector, events):
    """Cobija (NCP-IUU 2023) × unknown reefer triggers iuu + reefer + zone + foc + duration."""
    result = detector.score_event(
        events["cobija_critical"],
        vessel_a=_vessel_a_imo("7330399", name="Cobija"),
    )
    assert result is not None
    triggered = {s.id: s for s in result.signals if s.triggered}
    assert "iuu_or_sanctioned" in triggered
    assert "reefer_not_authorized" in triggered
    assert "outside_authorized_zone" in triggered
    assert "foc_flag" in triggered
    assert "duration_long" in triggered
    # Without an AIS gap we expect 0.25 + 0.20 + 0.15 + 0.05 + 0.05 = 0.70
    assert result.score == pytest.approx(0.70, abs=0.001)
    assert result.tier == "FLAGGED"


def test_cobija_with_ais_gap_critical(detector, events):
    """Cobija + AIS gap during the encounter → 0.90 cap, CRITICAL."""
    fake_gap = [{"start": "2026-04-19T10:00:00Z", "end": "2026-04-19T13:00:00Z"}]
    result = detector.score_event(
        events["cobija_critical"],
        vessel_a=_vessel_a_imo("7330399", name="Cobija"),
        vessel_a_gaps=fake_gap,
    )
    assert result is not None
    assert result.score == pytest.approx(SCORE_CAP, abs=0.001)
    assert result.tier == "CRITICAL"


def test_synthetic_critical_all_signals(detector, events):
    """All six signals triggered → 0.90 cap, CRITICAL."""
    fake_gap = [{"start": "2026-04-20T20:00:00Z", "end": "2026-04-20T22:00:00Z"}]
    result = detector.score_event(
        events["synthetic_critical_all_signals"],
        vessel_a=_vessel_a_imo("8514772", name="STS-50"),
        vessel_a_gaps=fake_gap,
    )
    assert result is not None
    assert result.score == pytest.approx(SCORE_CAP, abs=0.001)
    assert result.tier == "CRITICAL"
    assert all(s.triggered for s in result.signals)


def test_foc_panama_alone_not_enough(detector_with_authorized_reefers, events):
    """With auth list populated: a FOC flag + long duration alone → score below FLAGGED.

    Tests that the low FOC weight (0.05) does not over-flag legitimate Panama reefers.
    """
    # Use a non-auth reefer (1111111) so reefer_not_authorized triggers, but
    # this fixture is in 48.1 — we expect outside_zone (0.15) + reefer_not_auth
    # (0.25) + foc (0.05) + duration_long (0.05) = 0.50 → FLAGGED in current
    # stub state (no auth list). This test confirms the FOC weight alone (0.05)
    # without triggering the structural signals would not reach FLAGGED.
    panama_only_event = {
        "id": "test-foc-strict",
        "start": "2026-04-20T10:00:00Z",
        "end": "2026-04-20T19:00:00Z",
        "position": {"lat": -62.5, "lon": -58.0},
        "encounter": {
            "encounteredVessel": {
                "name": "Tukuma Arctica",
                "imo": "9822867",
                "flag": "Panama",
            }
        },
    }
    result = detector_with_authorized_reefers.score_event(
        panama_only_event,
        vessel_a=_vessel_a_imo("9827891", name="Antarctic Endurance", flag="NOR"),
    )
    assert result is not None
    triggered_ids = {s.id for s in result.signals if s.triggered}
    assert "reefer_not_authorized" not in triggered_ids
    assert "foc_flag" in triggered_ids
    # Only outside_zone (0.15) + foc (0.05) + duration_long (0.05) = 0.25
    assert result.score < TIER_FLAGGED, (
        f"FOC + duration alone should not reach FLAGGED, got {result.score}"
    )


def test_polar_night_note_present(detector, events):
    """June encounter at -65° latitude → polar-night note should fire."""
    result = detector.score_event(
        events["polar_night_june"],
        vessel_a=_vessel_a_imo("9999999", name="Polar Trawler"),
    )
    assert result is not None
    assert any("polar night" in n.lower() for n in result.notes), result.notes


def test_authorized_reefers_empty_warning_note(detector, events):
    """In stub state, the per-encounter note about the empty auth list must be present."""
    result = detector.score_event(
        events["aker_intra_fleet"],
        vessel_a=_vessel_a_imo("9827891"),
    )
    assert result is not None
    assert any("not yet compiled" in n.lower() for n in result.notes), result.notes


def test_ais_gap_signal_overlaps_window(detector, events):
    gap_overlapping = [{"start": "2026-04-23T11:00:00Z", "end": "2026-04-23T14:00:00Z"}]
    result = detector.score_event(
        events["ais_gap_during_encounter"],
        vessel_a=_vessel_a_imo("9827891"),
        vessel_a_gaps=gap_overlapping,
    )
    assert result is not None
    triggered = {s.id for s in result.signals if s.triggered}
    assert "ais_gap" in triggered

    # And a gap that does NOT overlap should NOT trigger.
    gap_far_off = [{"start": "2026-03-01T00:00:00Z", "end": "2026-03-01T01:00:00Z"}]
    result2 = detector.score_event(
        events["ais_gap_during_encounter"],
        vessel_a=_vessel_a_imo("9827891"),
        vessel_a_gaps=gap_far_off,
    )
    assert result2 is not None
    triggered2 = {s.id for s in result2.signals if s.triggered}
    assert "ais_gap" not in triggered2


# ----- Determinism + aggregation -------------------------------------------


def test_determinism(detector, events):
    """Same input twice → equal serialised output."""
    res1 = detector.score_event(events["cobija_critical"], vessel_a=_vessel_a_imo("7330399"))
    res2 = detector.score_event(events["cobija_critical"], vessel_a=_vessel_a_imo("7330399"))
    assert res1 is not None and res2 is not None
    assert res1.to_dict() == res2.to_dict()


def test_partition_and_summarise(detector, events):
    """Mixed batch partitions correctly and produces a coherent summary."""
    scored = []
    cases = [
        ("cobija_critical", "7330399", "Cobija"),
        ("aker_intra_fleet", "9827891", "Antarctic Endurance"),
        ("synthetic_critical_all_signals", "8514772", "STS-50"),
    ]
    for key, imo, name in cases:
        r = detector.score_event(events[key], vessel_a=_vessel_a_imo(imo, name=name))
        if r:
            scored.append(r)

    krill, area, below = partition_by_section(scored)
    assert len(krill) + len(area) + len(below) == len(scored)
    summary = summarise(scored)
    assert summary["counts"]["scanned"] == len(scored)
    # At least one IUU vessel (Cobija or STS-50) must appear.
    assert summary["iuu_appearances"], summary
    assert summary["calibration_version"] == CALIBRATION_VERSION


# ----- Report rendering -----------------------------------------------------


def test_render_html_self_contained(detector, events, tmp_path):
    """Rendered HTML is small, self-contained, and contains no <script>."""
    scored = []
    for key in ["cobija_critical", "aker_intra_fleet", "synthetic_critical_all_signals"]:
        r = detector.score_event(events[key], vessel_a=_vessel_a_imo("9827891"))
        if r:
            scored.append(r)

    out = tmp_path / "test_report.html"
    rendered = render_transhipment_review(
        scored,
        since=datetime(2026, 4, 21, tzinfo=UTC),
        until=datetime(2026, 4, 27, tzinfo=UTC),
        out_path=out,
    )
    assert rendered.exists()
    html = rendered.read_text(encoding="utf-8")
    assert html.startswith("<!DOCTYPE html>")
    assert "<script" not in html.lower(), "report must not contain <script> tags"
    assert rendered.stat().st_size < 500_000, "report exceeded 500 KB target"
    # Every <a href=...> must point to a known public source.
    allowed = (
        "globalfishingwatch.org",
        "ccamlr.org",
        "equasis.org",
        "itfglobal.org",
        "asoc.org",
    )
    hrefs = re.findall(r'href="([^"]+)"', html)
    for href in hrefs:
        if href.startswith(("http://", "https://")):
            assert any(domain in href for domain in allowed), f"unexpected external href: {href}"
    # Calibration version in footer.
    assert CALIBRATION_VERSION in html
    # Stub banner present (auth reefers list empty in real config/).
    assert "not yet compiled" in html.lower()


def test_render_html_handles_empty_input(tmp_path):
    """Empty encounter set still renders a valid report with zero counts."""
    out = tmp_path / "empty.html"
    rendered = render_transhipment_review(
        [],
        since=datetime(2026, 4, 21, tzinfo=UTC),
        until=datetime(2026, 4, 27, tzinfo=UTC),
        out_path=out,
    )
    html = rendered.read_text(encoding="utf-8")
    # Squash all whitespace + tags so we can assert prose phrases without coupling to markup.
    flat = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)).strip()
    assert "0 encounters scanned" in flat
    assert "No flagged encounters" in flat
