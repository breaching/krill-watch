"""Vessel database loader and Pydantic models for the CCAMLR-licensed krill fleet.

The source of truth is ``config/krill_fleet.json`` — a hand-curated list of vessels
authorised to fish krill under CCAMLR for the current season, plus the CPWF
campaign vessel(s) marked as ``friendly``.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, field_validator

VesselStatus = Literal["active", "verify", "placeholder", "friendly"]
VesselMission = Literal["krill", "whaling", "iuu_fishing"]


class HomePort(BaseModel):
    """Public-record home port for a vessel that has no live AIS feed.

    We expose this as a fall-back ``last_position`` so silent whaling /
    IUU trawlers still appear on the map (clearly marked "no AIS — last
    known port"). Source for these coordinates is open registry data
    (port directories, vessel-tracking site profiles), not satellite or
    AIS — the frontend distinguishes them visually so the journalist
    never confuses a port marker for a live ping.
    """

    name: str
    lat: float
    lon: float
    country: str | None = None
    note: str | None = None


class Vessel(BaseModel):
    """A single tracked vessel record.

    The ``mission`` tag is what distinguishes which CPWF campaign this vessel
    belongs to. Default ``krill`` keeps the original krill-fishery semantics;
    ``whaling`` covers Japanese / Icelandic / Norwegian factory whalers and
    chasers; ``iuu_fishing`` covers Chinese super-trawlers in West Africa /
    Galápagos and other IUU campaigns.
    """

    name: str
    imo: str | None = None
    mmsi: str | None = None
    flag: str
    operator: str
    registered_owner: str | None = None
    length_m: float | None = None
    built: int | None = None
    vessel_type: str | None = None
    status: VesselStatus = "active"
    mission: VesselMission = "krill"
    friendly: bool = False
    notes: str | None = None
    # Optional last-known port. Used as a fallback "position" for vessels
    # that have no MMSI / no live AIS. The API attaches a ``position_source``
    # flag so the frontend can render these distinctly from real pings.
    home_port: HomePort | None = None

    @field_validator("imo")
    @classmethod
    def _validate_imo(cls, v: str | None) -> str | None:
        """IMO numbers are 7 digits. Allow None for unverified vessels."""
        if v is None or v == "":
            return None
        digits = "".join(ch for ch in v if ch.isdigit())
        if len(digits) != 7:
            raise ValueError(f"IMO must be 7 digits, got: {v!r}")
        return digits

    @field_validator("mmsi")
    @classmethod
    def _validate_mmsi(cls, v: str | None) -> str | None:
        """MMSIs are 9 digits. Allow None for unverified vessels."""
        if v is None or v == "":
            return None
        digits = "".join(ch for ch in v if ch.isdigit())
        if len(digits) != 9:
            raise ValueError(f"MMSI must be 9 digits, got: {v!r}")
        return digits

    @property
    def has_identifiers(self) -> bool:
        """True if at least one of IMO or MMSI is present."""
        return bool(self.imo or self.mmsi)

    @staticmethod
    def _is_pending(value: str | None) -> bool:
        """A string field is "pending" when it is missing or set to TBD/unknown."""
        if value is None:
            return True
        v = value.strip().lower()
        return v in {"", "tbd", "unknown", "n/a", "—", "-"}

    @property
    def ownership_pending(self) -> bool:
        """True when operator or registered_owner is missing or marked TBD.

        We deliberately keep these vessels in the dashboard with a "ownership
        pending" badge instead of either inventing data or hiding the gap —
        opacity of beneficial ownership is one of the strongest journalist
        signals for the Krill Wars campaign.
        """
        if self.friendly:
            return False
        return self._is_pending(self.operator) or self._is_pending(self.registered_owner)


class FleetMetadata(BaseModel):
    """Metadata block describing the fleet snapshot."""

    source: str
    source_url: str | None = None
    last_updated: str
    season: str | None = None
    notes: str | None = None


class Fleet(BaseModel):
    """Top-level fleet container."""

    metadata: FleetMetadata
    vessels: list[Vessel] = Field(default_factory=list)

    def by_name(self, name: str) -> Vessel | None:
        """Find a vessel by case-insensitive name match."""
        target = name.strip().lower()
        for v in self.vessels:
            if v.name.lower() == target:
                return v
        return None

    def trackable(self) -> list[Vessel]:
        """Return vessels that have at least one identifier (IMO or MMSI)."""
        return [v for v in self.vessels if v.has_identifiers]

    def hostile(self) -> list[Vessel]:
        """Return non-friendly vessels (the krill fleet itself)."""
        return [v for v in self.vessels if not v.friendly]

    def friendly_vessels(self) -> list[Vessel]:
        """Return CPWF / campaign vessels marked friendly."""
        return [v for v in self.vessels if v.friendly]


def load_fleet(path: str | Path = "config/krill_fleet.json") -> Fleet:
    """Load and validate the fleet JSON file.

    Args:
        path: Path to the JSON file. Defaults to ``config/krill_fleet.json``.

    Returns:
        A validated :class:`Fleet` instance.

    Raises:
        FileNotFoundError: If the file does not exist.
        pydantic.ValidationError: If the JSON does not match the schema.
    """
    p = Path(path)
    with p.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    return Fleet.model_validate(data)
