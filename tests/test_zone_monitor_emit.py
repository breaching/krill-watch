"""Tests for the zone-monitor → incident emitter wiring (P3-T07)."""
from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from shapely.geometry import Polygon

from src.vessel_db import Vessel

from server.store import Store
from server.workers import _process_position
from server.zones import Zone, ZoneIndex


def _zone_index(*zones: Zone) -> ZoneIndex:
    """Build an in-memory ZoneIndex without re-reading the GeoJSON file."""
    idx = ZoneIndex.__new__(ZoneIndex)
    idx.zones = list(zones)
    return idx


def _vessel(slug: str = "antarctic_endurance") -> Vessel:
    return Vessel(
        name=slug.replace("_", " ").title(),
        mmsi="257100000",
        imo="9806079",
        flag="NO",
        operator="Aker BioMarine",
        category="krill_fishing",
        mission="krill",
        friendly=False,
    )


def _antarctic_polygon() -> Polygon:
    """Square polygon roughly around 60°S/-50°W. Enough to contain
    the test position at (-60, -50) and not much else."""
    return Polygon(
        [(-55, -65), (-45, -65), (-45, -55), (-55, -55), (-55, -65)]
    )


@pytest.mark.asyncio
async def test_zone_entered_in_mpa_emits_incident(tmp_path: Path) -> None:
    store = Store(tmp_path / "z.duckdb")
    try:
        mpa = Zone(
            id="D1MPA",
            name="Domain 1 MPA",
            category="mpa",
            geometry=_antarctic_polygon(),
        )
        zones = _zone_index(mpa)
        vessel = _vessel()
        ts = datetime(2026, 4, 28, 14, 0, tzinfo=UTC)

        with patch(
            "server.workers._emit_incident_safe",
            new_callable=AsyncMock,
        ) as mock_emit:
            await _process_position(
                vessel=vessel,
                ts=ts,
                lat=-60.0,
                lon=-50.0,
                sog=5.0,
                cog=180.0,
                raw={},
                store=store,
                zones=zones,
                bus=None,
            )

        assert mock_emit.call_count == 1
        payload = mock_emit.call_args.args[1]
        assert payload.event_type == "ZONE_ENTERED"
        assert payload.zone_code == "D1MPA"
        assert payload.severity == "CRITICAL"
        assert payload.vessel_slug == "antarctic_endurance"
        assert payload.position_lat == -60.0
        assert payload.position_lon == -50.0
    finally:
        store.close()


@pytest.mark.asyncio
async def test_zone_entered_in_galapagos_gmr_emits_critical_incident(
    tmp_path: Path,
) -> None:
    """Sprint 2: Galápagos Marine Reserve breach must emit a CRITICAL
    incident. Used to be skipped because the category gate only knew
    about CCAMLR (mpa / buffer_zone / penguin_buffer).
    """
    store = Store(tmp_path / "z.duckdb")
    try:
        gmr = Zone(
            id="GMR-Galapagos",
            name="Galápagos Marine Reserve",
            category="mpa_galapagos",
            geometry=_antarctic_polygon(),  # Reused — only the category gate matters here
            campaign="galapagos",
        )
        zones = _zone_index(gmr)
        vessel = _vessel(slug="long_da_001")
        ts = datetime(2026, 4, 28, 14, 0, tzinfo=UTC)

        with patch(
            "server.workers._emit_incident_safe",
            new_callable=AsyncMock,
        ) as mock_emit:
            await _process_position(
                vessel=vessel,
                ts=ts,
                lat=-60.0,
                lon=-50.0,
                sog=5.0,
                cog=180.0,
                raw={},
                store=store,
                zones=zones,
                bus=None,
            )

        assert mock_emit.call_count == 1
        payload = mock_emit.call_args.args[1]
        assert payload.event_type == "ZONE_ENTERED"
        assert payload.zone_code == "GMR-Galapagos"
        assert payload.severity == "CRITICAL"
    finally:
        store.close()


@pytest.mark.asyncio
async def test_zone_entered_in_iwc_sanctuary_emits_critical_incident(
    tmp_path: Path,
) -> None:
    """Sprint 2: a whaling vessel inside the IWC Southern Ocean Sanctuary
    must produce a CRITICAL incident page — that's the headline event
    for the whaling campaign."""
    store = Store(tmp_path / "z.duckdb")
    try:
        sanctuary = Zone(
            id="IWC-SO-Sanctuary",
            name="IWC Southern Ocean Whale Sanctuary",
            category="iwc_sanctuary",
            geometry=_antarctic_polygon(),
            campaign="whaling",
        )
        zones = _zone_index(sanctuary)
        vessel = _vessel(slug="kangei_maru")
        ts = datetime(2026, 4, 28, 14, 0, tzinfo=UTC)

        with patch(
            "server.workers._emit_incident_safe",
            new_callable=AsyncMock,
        ) as mock_emit:
            await _process_position(
                vessel=vessel,
                ts=ts,
                lat=-60.0,
                lon=-50.0,
                sog=5.0,
                cog=180.0,
                raw={},
                store=store,
                zones=zones,
                bus=None,
            )

        assert mock_emit.call_count == 1
        payload = mock_emit.call_args.args[1]
        assert payload.severity == "CRITICAL"
        assert payload.zone_code == "IWC-SO-Sanctuary"
    finally:
        store.close()


@pytest.mark.asyncio
async def test_zone_entered_in_west_africa_eez_emits_suspicious_incident(
    tmp_path: Path,
) -> None:
    """Sprint 2: an EEZ entry is investigative-grade (SUSPICIOUS) — a
    Chinese super-trawler in Mauritania's EEZ may or may not be licensed,
    but it deserves a citable URL for follow-up."""
    store = Store(tmp_path / "z.duckdb")
    try:
        eez = Zone(
            id="EEZ-MRT",
            name="Mauritania — Exclusive Economic Zone",
            category="eez_west_africa",
            geometry=_antarctic_polygon(),
            campaign="west-africa",
        )
        zones = _zone_index(eez)
        vessel = _vessel(slug="lurong_yuanyu_956")
        ts = datetime(2026, 4, 28, 14, 0, tzinfo=UTC)

        with patch(
            "server.workers._emit_incident_safe",
            new_callable=AsyncMock,
        ) as mock_emit:
            await _process_position(
                vessel=vessel,
                ts=ts,
                lat=-60.0,
                lon=-50.0,
                sog=5.0,
                cog=180.0,
                raw={},
                store=store,
                zones=zones,
                bus=None,
            )

        assert mock_emit.call_count == 1
        payload = mock_emit.call_args.args[1]
        assert payload.severity == "SUSPICIOUS"
        assert payload.zone_code == "EEZ-MRT"
    finally:
        store.close()


@pytest.mark.asyncio
async def test_zone_entered_in_fishery_subarea_skipped(tmp_path: Path) -> None:
    store = Store(tmp_path / "z.duckdb")
    try:
        # Fishery subareas are noisy and not flagged as incidents
        # (krill vessels live in them).
        sub = Zone(
            id="48.1",
            name="CCAMLR 48.1",
            category="fishery_subarea",
            geometry=_antarctic_polygon(),
        )
        zones = _zone_index(sub)
        vessel = _vessel()
        ts = datetime(2026, 4, 28, 14, 0, tzinfo=UTC)

        with patch(
            "server.workers._emit_incident_safe",
            new_callable=AsyncMock,
        ) as mock_emit:
            await _process_position(
                vessel=vessel,
                ts=ts,
                lat=-60.0,
                lon=-50.0,
                sog=5.0,
                cog=180.0,
                raw={},
                store=store,
                zones=zones,
                bus=None,
            )

        assert mock_emit.call_count == 0
    finally:
        store.close()


@pytest.mark.asyncio
async def test_friendly_vessel_in_mpa_skipped(tmp_path: Path) -> None:
    store = Store(tmp_path / "z.duckdb")
    try:
        mpa = Zone(
            id="D1MPA",
            name="Domain 1 MPA",
            category="mpa",
            geometry=_antarctic_polygon(),
        )
        zones = _zone_index(mpa)
        vessel = Vessel(
            name="Sea Shepherd",
            mmsi="338100000",
            imo="9999999",
            flag="CPWF",
            operator="CPWF",
            category="ngo",
            mission="krill",
            friendly=True,
        )
        ts = datetime(2026, 4, 28, 14, 0, tzinfo=UTC)

        with patch(
            "server.workers._emit_incident_safe",
            new_callable=AsyncMock,
        ) as mock_emit:
            await _process_position(
                vessel=vessel,
                ts=ts,
                lat=-60.0,
                lon=-50.0,
                sog=5.0,
                cog=180.0,
                raw={},
                store=store,
                zones=zones,
                bus=None,
            )

        # Friendly vessels short-circuit to severity=CPWF, which is
        # outside the {CRITICAL, SUSPICIOUS, WATCH} set, so no incident.
        assert mock_emit.call_count == 0
    finally:
        store.close()


@pytest.mark.asyncio
async def test_idempotent_repeat_position_does_not_re_emit(tmp_path: Path) -> None:
    """Two ticks of the same position only count as ONE entry — the
    second tick is a no-op because the vessel is still in the zone."""
    store = Store(tmp_path / "z.duckdb")
    try:
        mpa = Zone(
            id="D1MPA",
            name="Domain 1 MPA",
            category="mpa",
            geometry=_antarctic_polygon(),
        )
        zones = _zone_index(mpa)
        vessel = _vessel()

        with patch(
            "server.workers._emit_incident_safe",
            new_callable=AsyncMock,
        ) as mock_emit:
            for i in range(3):
                await _process_position(
                    vessel=vessel,
                    ts=datetime(2026, 4, 28, 14, i, tzinfo=UTC),
                    lat=-60.0,
                    lon=-50.0,
                    sog=5.0,
                    cog=180.0,
                    raw={},
                    store=store,
                    zones=zones,
                    bus=None,
                )

        # Only the first tick triggers the entry event + the emit.
        assert mock_emit.call_count == 1
    finally:
        store.close()
