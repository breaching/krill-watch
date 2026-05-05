"""Tests for the externalized severity engine.

The whole point of P1.5 is that *every* SUSPICIOUS / CRITICAL label must be
defensible by pointing at a rule. These tests pin the contract: the engine
produces a trace with a non-empty reason for every contributing rule, and
hard_critical short-circuits before any further rule fires.
"""
from __future__ import annotations

import json
from pathlib import Path

from src.severity import SeverityEngine

REAL_RULES = Path(__file__).resolve().parent.parent / "config/severity_rules.json"


def _engine() -> SeverityEngine:
    return SeverityEngine(REAL_RULES)


def _profile(**risk_or_activity) -> dict:
    risk = risk_or_activity.get("risk", {})
    activity = risk_or_activity.get("activity", {})
    return {"risk": risk, "activity": activity}


def test_quiet_vessel_is_normal() -> None:
    out = _engine().score(_profile())
    assert out["severity"] == "NORMAL"
    assert out["score"] == 0
    assert out["trace"] == []


def test_iuu_hit_short_circuits_to_critical() -> None:
    p = _profile(risk={"watchlist_hits": [{"list": "IUU"}]})
    out = _engine().score(p)
    assert out["severity"] == "CRITICAL"
    assert any(t["critical"] for t in out["trace"])


def test_ais_gap_in_mpa_is_critical() -> None:
    p = _profile(risk={"ais_gaps_critical": 1})
    out = _engine().score(p)
    assert out["severity"] == "CRITICAL"


def test_encounters_high_promotes_to_suspicious() -> None:
    p = _profile(activity={"encounter_count": 6, "loitering_count": 6})
    out = _engine().score(p)
    assert out["severity"] == "SUSPICIOUS"
    ids = {t["id"] for t in out["trace"]}
    assert "encounters_high" in ids
    assert "loitering_med" in ids


def test_one_encounter_only_is_watch() -> None:
    p = _profile(activity={"encounter_count": 1})
    out = _engine().score(p)
    assert out["severity"] == "WATCH"
    assert out["score"] == 1


def test_operator_watchlist_floor_promotes_to_watch() -> None:
    p = _profile(risk={"watchlist_hits": [{"list": "OPERATOR-WATCH"}]})
    out = _engine().score(p)
    # floor_score=2 ≥ WATCH min_score=1
    assert out["severity"] in ("WATCH", "SUSPICIOUS")
    assert out["score"] >= 2


def test_passthrough_caps_at_configured_max(tmp_path: Path) -> None:
    rules = {
        "metadata": {"version": "test"},
        "tiers": [
            {"name": "SUSPICIOUS", "min_score": 3},
            {"name": "WATCH", "min_score": 1},
            {"name": "NORMAL", "min_score": 0},
        ],
        "rules": [
            {
                "id": "gaps",
                "kind": "passthrough",
                "field": "risk.ais_gaps_suspicious",
                "score_per_unit": 1,
                "cap": 2,
                "reason": "Suspicious gaps",
            }
        ],
    }
    path = tmp_path / "r.json"
    path.write_text(json.dumps(rules), encoding="utf-8")
    eng = SeverityEngine(path)
    # 50 gaps should still cap at 2 points → WATCH not SUSPICIOUS.
    out = eng.score(_profile(risk={"ais_gaps_suspicious": 50}))
    assert out["score"] == 2
    assert out["severity"] == "WATCH"


def test_trace_carries_rule_reason() -> None:
    p = _profile(activity={"encounter_count": 6})
    out = _engine().score(p)
    matched = [t for t in out["trace"] if t["id"] == "encounters_high"]
    assert matched and matched[0]["reason"]


def test_rules_version_round_trips() -> None:
    out = _engine().score(_profile())
    assert out["rules_version"]


def test_fishing_in_no_take_mpa_is_hard_critical() -> None:
    p = _profile(activity={"fishing_regions": {"events_in_mpa_no_take": 1}})
    out = _engine().score(p)
    assert out["severity"] == "CRITICAL"
    assert any(t["id"] == "fishing_in_no_take_mpa" and t["critical"] for t in out["trace"])


def test_fishing_in_mpa_promotes_to_suspicious() -> None:
    p = _profile(
        activity={
            "fishing_regions": {
                "events_in_mpa": 4,
                "events_in_mpa_no_take": 0,
            }
        }
    )
    out = _engine().score(p)
    assert out["severity"] == "SUSPICIOUS"
    ids = {t["id"] for t in out["trace"]}
    assert "fishing_in_mpa" in ids
    assert "fishing_in_no_take_mpa" not in ids


def test_no_fishing_regions_does_not_fire_mpa_rules() -> None:
    p = _profile(activity={"fishing_regions": {"events_in_mpa": 0, "events_in_mpa_no_take": 0}})
    out = _engine().score(p)
    ids = {t["id"] for t in out["trace"]}
    assert "fishing_in_mpa" not in ids
    assert "fishing_in_no_take_mpa" not in ids
