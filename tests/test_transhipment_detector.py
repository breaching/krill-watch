"""Tests for TranshipmentDetector.

Two headline tests mirror the calibration.md validation table:
- stub_state: both external datasets (OFAC, CM 10-09) are empty stubs → Tukuma
  Arctica yields CONFIRMED_WATCHLIST (reefer watchlist hit only).
- with_authorized_list: a synthetic CM 10-09 file that includes Tukuma Arctica →
  result upgrades to AUTHORIZED_CM1009.
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from src.transhipment_detector import (
    TranshipmentDetector,
    TranshipmentSignal,
)

# --- helpers ------------------------------------------------------------------

TUKUMA_IMO = "9822867"
TUKUMA_NAME = "Tukuma Arctica"
UNKNOWN_IMO = "9999999"
UNKNOWN_NAME = "Mystery Reefer"


def _empty_ofac(tmp_path: Path) -> Path:
    p = tmp_path / "ofac.json"
    p.write_text(json.dumps({"vessels": []}), encoding="utf-8")
    return p


def _empty_authorized(tmp_path: Path) -> Path:
    p = tmp_path / "authorized.json"
    p.write_text(json.dumps({"reefers": []}), encoding="utf-8")
    return p


def _authorized_with_tukuma(tmp_path: Path) -> Path:
    p = tmp_path / "authorized_tukuma.json"
    data = {
        "reefers": [
            {"id": "tukuma-arctica", "name": "Tukuma Arctica", "imo": TUKUMA_IMO}
        ]
    }
    p.write_text(json.dumps(data), encoding="utf-8")
    return p


def _ofac_with_vessel(tmp_path: Path, imo: str, name: str) -> Path:
    p = tmp_path / "ofac_hit.json"
    data = {"vessels": [{"name": name, "imo": imo, "program": "GLOMAG"}]}
    p.write_text(json.dumps(data), encoding="utf-8")
    return p


# --- stub-state (both external datasets empty) --------------------------------


def test_aker_intra_fleet_under_stub_state(tmp_path: Path) -> None:
    """Tukuma Arctica hits reefer watchlist; CM 10-09 list is empty stub → CONFIRMED_WATCHLIST."""
    detector = TranshipmentDetector(
        authorized_path=_empty_authorized(tmp_path),
        ofac_path=_empty_ofac(tmp_path),
    )
    result = detector.assess(
        "antarctic_endurance",
        counterparty_imo=TUKUMA_IMO,
        counterparty_name=TUKUMA_NAME,
    )
    assert result.signal == TranshipmentSignal.CONFIRMED_WATCHLIST
    assert result.reefer_match is not None
    assert result.authorized_match is None
    assert result.ofac_match is None


def test_stub_state_unknown_vessel_is_undeclared(tmp_path: Path) -> None:
    """Unknown vessel with IMO but absent from all lists → UNDECLARED."""
    detector = TranshipmentDetector(
        authorized_path=_empty_authorized(tmp_path),
        ofac_path=_empty_ofac(tmp_path),
    )
    result = detector.assess(
        "antarctic_endurance",
        counterparty_imo=UNKNOWN_IMO,
        counterparty_name=UNKNOWN_NAME,
    )
    assert result.signal == TranshipmentSignal.UNDECLARED
    assert result.reefer_match is None
    assert result.authorized_match is None


def test_stub_state_no_identity_is_insufficient(tmp_path: Path) -> None:
    detector = TranshipmentDetector(
        authorized_path=_empty_authorized(tmp_path),
        ofac_path=_empty_ofac(tmp_path),
    )
    result = detector.assess("antarctic_endurance")
    assert result.signal == TranshipmentSignal.INSUFFICIENT_DATA


# --- with populated CM 10-09 authorized list ----------------------------------


def test_aker_intra_fleet_with_authorized_list(tmp_path: Path) -> None:
    """When CM 10-09 list contains Tukuma Arctica, signal upgrades to AUTHORIZED_CM1009."""
    detector = TranshipmentDetector(
        authorized_path=_authorized_with_tukuma(tmp_path),
        ofac_path=_empty_ofac(tmp_path),
    )
    result = detector.assess(
        "antarctic_endurance",
        counterparty_imo=TUKUMA_IMO,
        counterparty_name=TUKUMA_NAME,
    )
    assert result.signal == TranshipmentSignal.AUTHORIZED_CM1009
    assert result.reefer_match is not None
    assert result.authorized_match is not None


def test_authorized_vessel_not_on_reefer_watchlist(tmp_path: Path) -> None:
    """A vessel on CM 10-09 list but NOT on reefer watchlist → still UNDECLARED (reefer unknown)."""
    authorized = tmp_path / "auth.json"
    authorized.write_text(
        json.dumps({"reefers": [{"name": UNKNOWN_NAME, "imo": UNKNOWN_IMO}]}),
        encoding="utf-8",
    )
    detector = TranshipmentDetector(
        authorized_path=authorized,
        ofac_path=_empty_ofac(tmp_path),
    )
    result = detector.assess(
        "antarctic_endurance",
        counterparty_imo=UNKNOWN_IMO,
        counterparty_name=UNKNOWN_NAME,
    )
    # reefer not on watchlist but is authorized — signal is UNDECLARED because
    # the reefer watchlist (curated evidence) had no hit; authorized match alone
    # is not enough for AUTHORIZED_CM1009 (requires reefer_match too).
    assert result.signal == TranshipmentSignal.UNDECLARED
    assert result.reefer_match is None
    assert result.authorized_match is not None


# --- OFAC escalation ----------------------------------------------------------


def test_ofac_sanctioned_escalates_above_watchlist(tmp_path: Path) -> None:
    """OFAC hit on counterparty overrides everything else → OFAC_SANCTIONED."""
    detector = TranshipmentDetector(
        authorized_path=_empty_authorized(tmp_path),
        ofac_path=_ofac_with_vessel(tmp_path, TUKUMA_IMO, TUKUMA_NAME),
    )
    result = detector.assess(
        "antarctic_endurance",
        counterparty_imo=TUKUMA_IMO,
        counterparty_name=TUKUMA_NAME,
    )
    assert result.signal == TranshipmentSignal.OFAC_SANCTIONED
    assert result.ofac_match is not None


def test_ofac_escalates_even_for_unknown_vessel(tmp_path: Path) -> None:
    """OFAC-sanctioned vessel not on reefer watchlist still yields OFAC_SANCTIONED."""
    detector = TranshipmentDetector(
        authorized_path=_empty_authorized(tmp_path),
        ofac_path=_ofac_with_vessel(tmp_path, UNKNOWN_IMO, UNKNOWN_NAME),
    )
    result = detector.assess(
        "fu_xing_hai",
        counterparty_imo=UNKNOWN_IMO,
    )
    assert result.signal == TranshipmentSignal.OFAC_SANCTIONED


# --- name-only matching -------------------------------------------------------


def test_reefer_match_by_name_when_no_imo(tmp_path: Path) -> None:
    """Antarctic Provider has no IMO in the watchlist; name match should still work."""
    detector = TranshipmentDetector(
        authorized_path=_empty_authorized(tmp_path),
        ofac_path=_empty_ofac(tmp_path),
    )
    result = detector.assess(
        "antarctic_endurance",
        counterparty_name="Antarctic Provider",
    )
    assert result.signal == TranshipmentSignal.CONFIRMED_WATCHLIST
    assert result.reefer_match is not None
    assert result.reefer_match.get("matched_field") == "name"


def test_reefer_match_is_case_insensitive(tmp_path: Path) -> None:
    detector = TranshipmentDetector(
        authorized_path=_empty_authorized(tmp_path),
        ofac_path=_empty_ofac(tmp_path),
    )
    result = detector.assess(
        "antarctic_endurance",
        counterparty_name="tukuma arctica",  # lowercase
    )
    assert result.signal == TranshipmentSignal.CONFIRMED_WATCHLIST


# --- real config files (integration) ------------------------------------------


def test_real_config_tukuma_is_watchlist() -> None:
    """Integration: using the actual config files, Tukuma Arctica is CONFIRMED_WATCHLIST."""
    detector = TranshipmentDetector()  # uses CONFIG_ROOT paths
    result = detector.assess(
        "antarctic_endurance",
        counterparty_imo=TUKUMA_IMO,
        counterparty_name=TUKUMA_NAME,
    )
    # CM 10-09 list is an empty stub → no authorized_match
    assert result.signal == TranshipmentSignal.CONFIRMED_WATCHLIST


def test_real_config_ofac_is_stub_so_no_escalation() -> None:
    """Integration: real OFAC config is an empty stub → no OFAC hits."""
    detector = TranshipmentDetector()
    result = detector.assess(
        "antarctic_endurance",
        counterparty_imo=UNKNOWN_IMO,
        counterparty_name=UNKNOWN_NAME,
    )
    assert result.signal == TranshipmentSignal.UNDECLARED
    assert result.ofac_match is None
