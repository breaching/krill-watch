"""Tests for the Marine Regions / maritime-zones extension of ZoneIndex.

Verifies:

* committed bbox polygons load alongside CCAMLR
* point-in-polygon tagging is correct for the 4 added campaigns
  (Galápagos, West Africa Senegal/Mauritania/Guinea, IWC sanctuary)
* severity_for() upgrades EEZ to SUSPICIOUS, GMR / IWC to CRITICAL
* campaigns_for() returns the campaign tag the UI uses to route alerts
"""
from __future__ import annotations

from pathlib import Path

import pytest

from server.zones import ZoneIndex

ROOT = Path(__file__).resolve().parent.parent
CCAMLR_PATH = ROOT / "config" / "ccamlr_areas.geojson"
MARITIME_DIR = ROOT / "config" / "maritime_zones"


@pytest.fixture(scope="module")
def index() -> ZoneIndex:
    return ZoneIndex(CCAMLR_PATH, maritime_zones_dir=MARITIME_DIR)


# ---------- Loading --------------------------------------------------------


def test_loads_ccamlr_and_maritime_zones(index: ZoneIndex) -> None:
    categories = {z.category for z in index.zones}
    # CCAMLR set
    assert "fishery_subarea" in categories
    assert "mpa" in categories
    # Maritime extension set
    assert "eez_west_africa" in categories
    assert "mpa_galapagos" in categories
    assert "iwc_sanctuary" in categories


def test_west_africa_eez_polygons_are_distinct(index: ZoneIndex) -> None:
    eez_zones = [z for z in index.zones if z.category == "eez_west_africa"]
    ids = {z.id for z in eez_zones}
    assert {"EEZ-SEN", "EEZ-MRT", "EEZ-GIN"} <= ids


# ---------- Point-in-polygon — known campaign locations --------------------


@pytest.mark.parametrize(
    "lat,lon,expected_id,expected_campaign",
    [
        # Mauritania EEZ — common Lurong Yuanyu operating area (~18°N, -17°W).
        (18.5, -17.0, "EEZ-MRT", "west-africa"),
        # Senegal EEZ — coast off Dakar.
        (14.5, -17.5, "EEZ-SEN", "west-africa"),
        # Guinea EEZ — Conakry approaches.
        (10.5, -15.0, "EEZ-GIN", "west-africa"),
        # Galápagos GMR — historical Chinese-fleet boundary area.
        (-1.0, -91.0, "GMR-Galapagos", "galapagos"),
        # IWC sanctuary — south of 40°S anywhere.
        (-50.0, 80.0, "IWC-SO-Sanctuary", "whaling"),
    ],
)
def test_point_lookups_resolve_to_expected_zone(
    index: ZoneIndex,
    lat: float,
    lon: float,
    expected_id: str,
    expected_campaign: str,
) -> None:
    zones = index.at(lat, lon)
    ids = [z.id for z in zones]
    assert expected_id in ids, f"point ({lat},{lon}) → {ids}"
    matched = next(z for z in zones if z.id == expected_id)
    assert matched.campaign == expected_campaign


def test_open_atlantic_point_is_not_in_any_eez(index: ZoneIndex) -> None:
    # Mid-Atlantic between South America and Africa.
    zones = index.at(0.0, -30.0)
    eez = [z for z in zones if z.category == "eez_west_africa"]
    assert eez == []


def test_north_pacific_is_not_in_galapagos_envelope(index: ZoneIndex) -> None:
    zones = index.at(20.0, -120.0)
    assert all(z.category != "mpa_galapagos" for z in zones)


def test_north_atlantic_is_not_in_iwc_sanctuary(index: ZoneIndex) -> None:
    zones = index.at(50.0, -30.0)
    assert all(z.category != "iwc_sanctuary" for z in zones)


# ---------- severity_for() --------------------------------------------------


def test_galapagos_breach_is_critical(index: ZoneIndex) -> None:
    zones = index.at(-1.0, -91.0)
    assert index.severity_for(zones) == "CRITICAL"


def test_iwc_sanctuary_breach_is_critical(index: ZoneIndex) -> None:
    zones = index.at(-50.0, 80.0)
    assert index.severity_for(zones) == "CRITICAL"


def test_eez_breach_is_suspicious(index: ZoneIndex) -> None:
    zones = index.at(18.5, -17.0)  # Mauritania EEZ
    # CCAMLR polygons don't reach West Africa, so the only hit is EEZ.
    assert index.severity_for(zones) == "SUSPICIOUS"


# ---------- campaigns_for() -------------------------------------------------


def test_campaigns_for_returns_galapagos(index: ZoneIndex) -> None:
    zones = index.at(-1.0, -91.0)
    assert "galapagos" in index.campaigns_for(zones)


def test_campaigns_for_returns_west_africa(index: ZoneIndex) -> None:
    zones = index.at(18.5, -17.0)
    assert "west-africa" in index.campaigns_for(zones)


def test_campaigns_for_returns_whaling_in_iwc_sanctuary(index: ZoneIndex) -> None:
    zones = index.at(-50.0, 80.0)
    assert "whaling" in index.campaigns_for(zones)


def test_campaigns_for_open_water_is_empty(index: ZoneIndex) -> None:
    zones = index.at(0.0, -30.0)
    assert index.campaigns_for(zones) == []


# ---------- No regressions on existing CCAMLR behaviour ---------------------


def test_ccamlr_subarea_481_still_fishery_zone(index: ZoneIndex) -> None:
    # A point clearly inside CCAMLR Subarea 48.1 (Antarctic Peninsula).
    zones = index.at(-62.0, -58.0)
    assert any(z.category == "fishery_subarea" for z in zones)
    assert index.severity_for(zones) in ("CRITICAL", "SUSPICIOUS", "FISHING_ZONE")
