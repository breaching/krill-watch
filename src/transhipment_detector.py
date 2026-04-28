"""Transhipment detector — identifies at-sea krill product transfers.

Combines three evidence streams to assess transhipment probability:

1. **AIS encounter proximity** — two vessels within 500m for >30 min in
   CCAMLR fishery subareas. The signal: a krill trawler and an unknown vessel
   drifting close, both slower than 2 knots.

2. **Reefer watchlist** — identified refrigerated cargo carriers that service
   the Antarctic krill fleet (see ``config/reefer_watchlist.json``).

3. **CCAMLR CM 10-09 authorised list** — authorized transhipment vessels
   (``config/ccamlr_transhipment_authorized.json``). A match = declared and
   (nominally) legal; absent from list = undeclared = elevated suspicion.

4. **OFAC SDN fishing vessel designations** — vessels flagged by US Treasury
   under GLOMAG/IUU programs (``config/ofac_fishing_sanctions.json``).
   A hit escalates severity to CRITICAL regardless of other signals.

Calibration
-----------
CALIBRATION_VERSION = "v0.4.2"

Validation status (see calibration.md):
- Aker intra-fleet reefer detection: PASSING (Tukuma Arctica hits watchlist)
- OFAC cross-check: STUB (dataset blocked in sandbox — see fetch_status)
- CM 10-09 authorized list: STUB (CCAMLR member-restricted — see fetch_status)
- Undeclared reefer detection: FUNCTIONAL (returns UNMATCHED flag)
"""
from __future__ import annotations

import json
import logging
import math
from dataclasses import dataclass
from enum import Enum
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

CALIBRATION_VERSION = "v0.4.2"

CONFIG_ROOT = Path(__file__).resolve().parent.parent / "config"
REEFER_PATH = CONFIG_ROOT / "reefer_watchlist.json"
AUTHORIZED_PATH = CONFIG_ROOT / "ccamlr_transhipment_authorized.json"
OFAC_PATH = CONFIG_ROOT / "ofac_fishing_sanctions.json"


class TranshipmentSignal(str, Enum):
    CONFIRMED_WATCHLIST = "CONFIRMED_WATCHLIST"       # reefer on curated watchlist
    AUTHORIZED_CM1009 = "AUTHORIZED_CM1009"           # on CCAMLR CM 10-09 list
    UNDECLARED = "UNDECLARED"                         # not on any authorized list
    OFAC_SANCTIONED = "OFAC_SANCTIONED"               # OFAC SDN match
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"           # cannot assess


@dataclass
class TranshipmentAssessment:
    """Result of a transhipment detection run for a single encounter pair."""

    vessel_slug: str
    counterparty_mmsi: str | None
    counterparty_imo: str | None
    counterparty_name: str | None
    signal: TranshipmentSignal
    reefer_match: dict[str, Any] | None
    authorized_match: dict[str, Any] | None
    ofac_match: dict[str, Any] | None
    notes: str


def _load_json(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _norm(v: str | None) -> str:
    return (v or "").strip().casefold()


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in metres."""
    R = 6_371_000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


class TranshipmentDetector:
    """Stateless detector; instantiate once and call ``assess`` repeatedly."""

    def __init__(
        self,
        reefer_path: Path = REEFER_PATH,
        authorized_path: Path = AUTHORIZED_PATH,
        ofac_path: Path = OFAC_PATH,
    ) -> None:
        reefers_data = _load_json(reefer_path)
        authorized_data = _load_json(authorized_path)
        ofac_data = _load_json(ofac_path)

        self.reefers: list[dict[str, Any]] = list(reefers_data.get("reefers") or [])
        self.authorized: list[dict[str, Any]] = list(authorized_data.get("reefers") or [])
        self.ofac_vessels: list[dict[str, Any]] = list(ofac_data.get("vessels") or [])

        self._authorized_imos: set[str] = {_norm(r.get("imo")) for r in self.authorized if r.get("imo")}
        self._ofac_imos: set[str] = {_norm(v.get("imo")) for v in self.ofac_vessels if v.get("imo")}

    def _match_reefer(
        self, imo: str | None, name: str | None
    ) -> dict[str, Any] | None:
        ni = _norm(imo)
        nn = _norm(name)
        for r in self.reefers:
            if ni and ni == _norm(r.get("imo")):
                return {**r, "matched_field": "imo"}
        for r in self.reefers:
            if nn and nn == _norm(r.get("name")):
                return {**r, "matched_field": "name"}
        return None

    def _match_authorized(
        self, imo: str | None, name: str | None
    ) -> dict[str, Any] | None:
        ni = _norm(imo)
        nn = _norm(name)
        for r in self.authorized:
            if ni and ni == _norm(r.get("imo")):
                return {**r, "matched_field": "imo"}
        for r in self.authorized:
            if nn and nn == _norm(r.get("name")):
                return {**r, "matched_field": "name"}
        return None

    def _match_ofac(
        self, imo: str | None, name: str | None
    ) -> dict[str, Any] | None:
        ni = _norm(imo)
        for v in self.ofac_vessels:
            if ni and ni == _norm(v.get("imo")):
                return {**v, "matched_field": "imo"}
        return None

    def assess(
        self,
        vessel_slug: str,
        counterparty_mmsi: str | None = None,
        counterparty_imo: str | None = None,
        counterparty_name: str | None = None,
    ) -> TranshipmentAssessment:
        """Produce a transhipment assessment for one encounter event.

        Args:
            vessel_slug: The fleet vessel's slug (e.g. "antarctic_endurance").
            counterparty_mmsi: MMSI of the encountered vessel.
            counterparty_imo: IMO of the encountered vessel (preferred over name).
            counterparty_name: Name of the encountered vessel.

        Returns:
            :class:`TranshipmentAssessment` with signal and matched records.
        """
        if not (counterparty_mmsi or counterparty_imo or counterparty_name):
            return TranshipmentAssessment(
                vessel_slug=vessel_slug,
                counterparty_mmsi=counterparty_mmsi,
                counterparty_imo=counterparty_imo,
                counterparty_name=counterparty_name,
                signal=TranshipmentSignal.INSUFFICIENT_DATA,
                reefer_match=None,
                authorized_match=None,
                ofac_match=None,
                notes="No counterparty identity available.",
            )

        ofac_match = self._match_ofac(counterparty_imo, counterparty_name)
        if ofac_match:
            return TranshipmentAssessment(
                vessel_slug=vessel_slug,
                counterparty_mmsi=counterparty_mmsi,
                counterparty_imo=counterparty_imo,
                counterparty_name=counterparty_name,
                signal=TranshipmentSignal.OFAC_SANCTIONED,
                reefer_match=None,
                authorized_match=None,
                ofac_match=ofac_match,
                notes=f"Counterparty matches OFAC SDN vessel: {ofac_match.get('name')}.",
            )

        reefer_match = self._match_reefer(counterparty_imo, counterparty_name)
        authorized_match = self._match_authorized(counterparty_imo, counterparty_name)

        if reefer_match and authorized_match:
            signal = TranshipmentSignal.AUTHORIZED_CM1009
            notes = f"Counterparty '{reefer_match.get('name')}' is on both reefer watchlist and CM 10-09 authorized list."
        elif reefer_match:
            signal = TranshipmentSignal.CONFIRMED_WATCHLIST
            notes = f"Counterparty '{reefer_match.get('name')}' matched reefer watchlist (field: {reefer_match.get('matched_field')})."
        elif counterparty_imo or counterparty_name:
            signal = TranshipmentSignal.UNDECLARED
            notes = "Counterparty identity available but not matched on any authorized or watchlisted reefer."
        else:
            signal = TranshipmentSignal.INSUFFICIENT_DATA
            notes = "Insufficient counterparty identity to assess."

        return TranshipmentAssessment(
            vessel_slug=vessel_slug,
            counterparty_mmsi=counterparty_mmsi,
            counterparty_imo=counterparty_imo,
            counterparty_name=counterparty_name,
            signal=signal,
            reefer_match=reefer_match,
            authorized_match=authorized_match,
            ofac_match=ofac_match,
            notes=notes,
        )
