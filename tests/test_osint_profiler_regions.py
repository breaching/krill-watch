"""Tests for the GFW-native zone enrichment in :mod:`src.osint_profiler`.

Locks in the contract for ``_summarise_event_regions`` — the helper that
walks GFW event payloads, extracts the authoritative ``regions`` block, and
returns counts/sets that drive the ``fishing_in_mpa*`` risk indicators.
"""

from __future__ import annotations

from src.osint_profiler import _summarise_event_regions


def _ev(**regions: object) -> dict:
    """Build a minimal fishing-event payload with a ``regions`` block."""
    return {"regions": regions}


def test_empty_event_list_returns_zero_counts() -> None:
    out = _summarise_event_regions([])
    assert out == {
        "events_total": 0,
        "events_in_mpa": 0,
        "events_in_mpa_no_take": 0,
        "events_in_ccamlr": 0,
        "events_on_high_seas": 0,
        "fao_zones": [],
        "rfmos": [],
    }


def test_event_with_no_regions_block_is_counted_in_total_only() -> None:
    out = _summarise_event_regions([{}, {"regions": None}])
    assert out["events_total"] == 2
    assert out["events_in_mpa"] == 0
    assert out["events_in_ccamlr"] == 0


def test_mpa_no_take_increments_no_take_counter() -> None:
    out = _summarise_event_regions(
        [_ev(mpa=["X"], mpaNoTake=["Y"])]
    )
    assert out["events_in_mpa"] == 1
    assert out["events_in_mpa_no_take"] == 1


def test_partial_no_take_counts_as_no_take() -> None:
    out = _summarise_event_regions(
        [_ev(mpa=["X"], mpaNoTakePartial=["Z"])]
    )
    assert out["events_in_mpa_no_take"] == 1


def test_ccamlr_rfmo_increments_ccamlr_counter() -> None:
    out = _summarise_event_regions(
        [
            _ev(rfmo=["CCAMLR", "IWC"], fao=["48", "48.1"]),
            _ev(rfmo=["IWC"]),
            _ev(rfmo=["ccamlr"]),  # case-insensitive match
        ]
    )
    assert out["events_in_ccamlr"] == 2
    assert "CCAMLR" in out["rfmos"]
    assert "IWC" in out["rfmos"]
    assert out["fao_zones"] == ["48", "48.1"]


def test_high_seas_events_are_counted() -> None:
    out = _summarise_event_regions(
        [_ev(highSeas=["63203"]), _ev(eez=["FRA"])]
    )
    assert out["events_on_high_seas"] == 1


def test_realistic_ccamlr_48_1_payload_matches_expected_shape() -> None:
    # Lifted from a real cached GFW response (data/cache/events_*.json).
    payload = {
        "regions": {
            "mpa": [],
            "eez": [],
            "rfmo": ["ACAP", "CCAMLR", "IWC"],
            "fao": ["48", "48.1"],
            "majorFao": ["48"],
            "eez12Nm": [],
            "highSeas": ["63203"],
            "mpaNoTakePartial": [],
            "mpaNoTake": [],
        }
    }
    out = _summarise_event_regions([payload])
    assert out["events_total"] == 1
    assert out["events_in_mpa"] == 0
    assert out["events_in_mpa_no_take"] == 0
    assert out["events_in_ccamlr"] == 1
    assert out["events_on_high_seas"] == 1
    assert out["fao_zones"] == ["48", "48.1"]
    assert "CCAMLR" in out["rfmos"]
