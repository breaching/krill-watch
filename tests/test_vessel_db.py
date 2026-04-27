"""Direct unit tests for the vessel database loader and ownership signal."""
from __future__ import annotations

import json
from pathlib import Path

from src.vessel_db import Vessel, load_fleet


def test_ownership_pending_when_operator_is_tbd() -> None:
    v = Vessel(name="X", flag="CHN", operator="TBD", registered_owner="TBD")
    assert v.ownership_pending is True


def test_ownership_pending_when_owner_is_tbd_only() -> None:
    v = Vessel(name="X", flag="CHN", operator="Real Co.", registered_owner="TBD")
    assert v.ownership_pending is True


def test_ownership_not_pending_when_both_set() -> None:
    v = Vessel(name="X", flag="CHN", operator="Real Co.", registered_owner="Real Holdings")
    assert v.ownership_pending is False


def test_friendly_vessel_never_flags_pending() -> None:
    v = Vessel(name="Bandero", flag="KNA", operator="CPWF", friendly=True)
    assert v.ownership_pending is False


def test_load_fleet_real_file_marks_known_tbds() -> None:
    fleet = load_fleet(Path(__file__).resolve().parent.parent / "config/krill_fleet.json")
    pending = {v.name for v in fleet.vessels if v.ownership_pending}
    assert "Long Fa" in pending
    assert "Yong Li" in pending
    assert "More Sodruzhestva" in pending


def test_fleet_round_trip_through_json(tmp_path: Path) -> None:
    """The shape we emit must round-trip through the loader."""
    payload = {
        "metadata": {"source": "test", "last_updated": "2026-04-27"},
        "vessels": [
            {"name": "A", "flag": "NOR", "operator": "Aker", "registered_owner": "Aker BioMarine ASA"},
            {"name": "B", "flag": "CHN", "operator": "TBD", "registered_owner": "TBD"},
        ],
    }
    p = tmp_path / "fleet.json"
    p.write_text(json.dumps(payload), encoding="utf-8")
    fleet = load_fleet(p)
    assert len(fleet.vessels) == 2
    assert fleet.vessels[0].ownership_pending is False
    assert fleet.vessels[1].ownership_pending is True
