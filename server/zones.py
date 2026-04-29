"""Geofence helpers — which polygon contains a given (lat, lon)?

The index started life as a pure-CCAMLR helper. As of sprint 2 of the
free-open-API integration push, it also loads Marine Regions EEZ polygons
and the IWC Southern Ocean Sanctuary so the Galápagos and West Africa
campaigns finally have backend zone detection (the campaigns existed in
the UI but emitted no ZONE_ENTERED events because no polygon covered the
relevant waters).

Layout:
    config/ccamlr_areas.geojson         Authoritative CCAMLR polygons.
    config/maritime_zones/*.geojson     One file per non-CCAMLR zone
                                        (EEZ, GMR, IWC sanctuary). Each
                                        committed polygon carries a
                                        ``fidelity`` property documenting
                                        whether it is bbox / envelope /
                                        upstream high-fidelity.

Refresh the high-fidelity EEZ polygons with
``python scripts/fetch_marine_regions.py --all``.
"""
from __future__ import annotations

import json
import logging
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path

from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry

logger = logging.getLogger(__name__)

ZONES_PATH = Path("config/ccamlr_areas.geojson")
MARITIME_ZONES_DIR = Path("config/maritime_zones")


@dataclass(frozen=True)
class Zone:
    """A named polygon with severity weight."""

    id: str
    name: str
    category: str
    geometry: BaseGeometry
    campaign: str | None = None
    fidelity: str | None = None

    @property
    def is_protected(self) -> bool:
        return self.category in (
            "mpa",
            "buffer_zone",
            "penguin_buffer",
            "mpa_galapagos",
            "iwc_sanctuary",
        )


class ZoneIndex:
    """Loads and queries the union of CCAMLR polygons + maritime zones."""

    def __init__(
        self,
        path: str | Path = ZONES_PATH,
        *,
        maritime_zones_dir: str | Path | None = MARITIME_ZONES_DIR,
    ) -> None:
        self.zones: list[Zone] = []
        self._load_geojson(Path(path))
        if maritime_zones_dir is not None:
            mz_dir = Path(maritime_zones_dir)
            if mz_dir.exists():
                for fp in sorted(mz_dir.glob("*.geojson")):
                    self._load_geojson(fp)
            else:
                logger.info(
                    "zones: %s does not exist — skipping non-CCAMLR maritime zones",
                    mz_dir,
                )

    def _load_geojson(self, path: Path) -> None:
        if not path.exists():
            logger.warning("zones: missing %s — skipping", path)
            return
        try:
            with path.open("r", encoding="utf-8") as fh:
                gj = json.load(fh)
        except (OSError, json.JSONDecodeError) as exc:
            logger.warning("zones: failed to load %s: %s — skipping", path, exc)
            return
        for feat in gj.get("features", []):
            props = feat.get("properties") or {}
            try:
                geometry = shape(feat["geometry"])
            except (KeyError, ValueError, TypeError) as exc:
                logger.debug("zones: skipping invalid geometry in %s: %s", path, exc)
                continue
            self.zones.append(
                Zone(
                    id=str(props.get("id") or props.get("name") or "zone"),
                    name=str(props.get("name") or props.get("id") or "zone"),
                    category=str(props.get("category") or "other"),
                    geometry=geometry,
                    campaign=props.get("campaign"),
                    fidelity=props.get("fidelity"),
                )
            )

    def at(self, lat: float | None, lon: float | None) -> list[Zone]:
        """Return every zone whose polygon contains the point."""
        if lat is None or lon is None:
            return []
        pt = Point(lon, lat)
        return [z for z in self.zones if z.geometry.contains(pt)]

    def severity_for(self, zones: Iterable[Zone]) -> str:
        """Translate a list of containing zones into a severity tag.

        Order matters: the most-severe match wins. Galápagos and IWC
        sanctuary breaches are CRITICAL on par with CCAMLR MPA entry.
        EEZ entries are SUSPICIOUS — investigative, not necessarily
        illegal (depends on flag, license, agreement).
        """
        zones = list(zones)
        if any(z.category in ("mpa", "mpa_galapagos", "iwc_sanctuary") for z in zones):
            return "CRITICAL"
        if any(z.category in ("buffer_zone", "penguin_buffer") for z in zones):
            return "SUSPICIOUS"
        if any(z.category == "eez_west_africa" for z in zones):
            return "SUSPICIOUS"
        if any(z.category == "fishery_subarea" for z in zones):
            return "FISHING_ZONE"
        return "OPEN_WATER"

    def campaigns_for(self, zones: Iterable[Zone]) -> list[str]:
        """Distinct campaign tags among the containing zones, in stable order."""
        seen: list[str] = []
        for z in zones:
            if z.campaign and z.campaign not in seen:
                seen.append(z.campaign)
        return seen
