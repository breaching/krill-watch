"""Tests for the reefer watchlist + counterparty extraction (P1.3).

These pin two contracts:

1. The counterparty extractor must accept the multiple shapes GFW returns —
   ``encounter.encounteredVessel``, ``encountered_vessel`` at the top level,
   or a ``relatedVessels`` list — without crashing on any of them.
2. A matched reefer surfaces as a structured record carrying ``matched_field``
   so the dashboard can answer *why* the match fired (IMO, name, etc.).
"""
from __future__ import annotations

import json
from pathlib import Path

from src.reefer_watch import (
    extract_counterparty,
    extract_encounter_counterparties,
    load_reefers,
    match_reefer,
    reefer_hit_count,
)

REAL = Path(__file__).resolve().parent.parent / "config/reefer_watchlist.json"


def test_real_reefer_file_loads() -> None:
    reefers = load_reefers(REAL)
    assert reefers, "expected curated reefers"
    for r in reefers:
        assert r.get("name")
        assert r.get("source_urls"), f"reefer {r.get('name')} has no source URLs"


def test_load_reefers_missing_file_returns_empty(tmp_path: Path) -> None:
    out = load_reefers(tmp_path / "nope.json")
    assert out == []


def test_extract_counterparty_canonical_shape() -> None:
    ev = {
        "encounter": {
            "encounteredVessel": {
                "id": "vid-2",
                "name": "Tukuma Arctica",
                "ssvid": "257123456",
                "imo": "9822867",
                "flag": "NOR",
            }
        }
    }
    cp = extract_counterparty(ev)
    assert cp is not None
    assert cp["name"] == "Tukuma Arctica"
    assert cp["imo"] == "9822867"
    assert cp["flag"] == "NOR"


def test_extract_counterparty_snake_case_alt() -> None:
    ev = {"encountered_vessel": {"name": "Lavinia", "imo": "9145598"}}
    cp = extract_counterparty(ev)
    assert cp is not None
    assert cp["name"] == "Lavinia"
    assert cp["imo"] == "9145598"


def test_extract_counterparty_related_vessels_list() -> None:
    ev = {"relatedVessels": [{"name": "Frio Forwarder", "imo": "9116456"}]}
    cp = extract_counterparty(ev)
    assert cp is not None
    assert cp["name"] == "Frio Forwarder"


def test_extract_counterparty_returns_none_when_absent() -> None:
    assert extract_counterparty({}) is None
    assert extract_counterparty({"encounter": {}}) is None
    assert extract_counterparty({"unrelated": "stuff"}) is None
    # Truly malformed inputs should not crash.
    assert extract_counterparty(None) is None  # type: ignore[arg-type]


def test_match_reefer_imo_takes_precedence_over_name() -> None:
    reefers = [
        {"id": "a", "name": "Decoy", "imo": "9822867"},
        {"id": "b", "name": "Tukuma Arctica", "imo": "0000000"},
    ]
    cp = {"name": "Tukuma Arctica", "imo": "9822867"}
    hit = match_reefer(cp, reefers)
    assert hit is not None
    assert hit["id"] == "a"
    assert hit["matched_field"] == "imo"


def test_match_reefer_falls_back_to_name() -> None:
    reefers = [{"id": "x", "name": "Tukuma Arctica", "imo": "9822867"}]
    cp = {"name": "TUKUMA ARCTICA"}
    hit = match_reefer(cp, reefers)
    assert hit is not None
    assert hit["matched_field"] == "name"


def test_match_reefer_no_hit_returns_none() -> None:
    reefers = [{"id": "x", "name": "Tukuma Arctica", "imo": "9822867"}]
    cp = {"name": "Random Trawler", "imo": "1111111"}
    assert match_reefer(cp, reefers) is None
    assert match_reefer(None, reefers) is None
    assert match_reefer({"name": "x"}, []) is None


def test_extract_encounter_counterparties_aggregates() -> None:
    reefers = [{"id": "x", "name": "Tukuma Arctica", "imo": "9822867"}]
    events = [
        {
            "start": "2026-01-01T00:00:00Z",
            "end": "2026-01-01T03:00:00Z",
            "position": {"lat": -62.5, "lon": -60.0},
            "encounter": {"encounteredVessel": {"name": "Tukuma Arctica", "imo": "9822867"}},
        },
        {
            "start": "2026-02-01T00:00:00Z",
            "end": "2026-02-01T01:00:00Z",
            "position": {"lat": -64.0, "lon": -56.0},
            "encounter": {"encounteredVessel": {"name": "Random Reefer", "imo": "9999999"}},
        },
        {
            "start": "2026-03-01T00:00:00Z",
            "end": "2026-03-01T01:00:00Z",
            "position": {"lat": -63.0, "lon": -58.0},
        },
    ]
    out = extract_encounter_counterparties(events, reefers)
    assert len(out) == 3
    assert out[0]["reefer_match"]["id"] == "x"
    assert out[1]["reefer_match"] is None
    assert out[2]["counterparty"] is None
    assert out[2]["reefer_match"] is None
    assert reefer_hit_count(out) == 1


def test_round_trip_reefer_file(tmp_path: Path) -> None:
    payload = {
        "metadata": {"source": "t", "last_updated": "2026-04-27"},
        "reefers": [{"id": "a", "name": "X", "imo": "1", "source_urls": ["https://e/x"]}],
    }
    p = tmp_path / "r.json"
    p.write_text(json.dumps(payload), encoding="utf-8")
    out = load_reefers(p)
    assert out[0]["id"] == "a"
