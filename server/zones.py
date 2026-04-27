"""Geofence helpers — which CCAMLR polygon contains a given (lat, lon)?"""
from __future__ import annotations

import json
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path

from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry

ZONES_PATH = Path("config/ccamlr_areas.geojson")


@dataclass(frozen=True)
class Zone:
    """A named polygon with severity weight."""

    id: str
    name: str
    category: str
    geometry: BaseGeometry

    @property
    def is_protected(self) -> bool:
        return self.category in ("mpa", "buffer_zone", "penguin_buffer")


class ZoneIndex:
    """Loads and queries the CCAMLR polygons in memory."""

    def __init__(self, path: str | Path = ZONES_PATH) -> None:
        with Path(path).open("r", encoding="utf-8") as fh:
            gj = json.load(fh)
        self.zones: list[Zone] = []
        for feat in gj.get("features", []):
            props = feat.get("properties") or {}
            self.zones.append(
                Zone(
                    id=str(props.get("id") or props.get("name") or "zone"),
                    name=str(props.get("name") or props.get("id") or "zone"),
                    category=str(props.get("category") or "other"),
                    geometry=shape(feat["geometry"]),
                )
            )

    def at(self, lat: float | None, lon: float | None) -> list[Zone]:
        """Return every zone whose polygon contains the point."""
        if lat is None or lon is None:
            return []
        pt = Point(lon, lat)
        return [z for z in self.zones if z.geometry.contains(pt)]

    def severity_for(self, zones: Iterable[Zone]) -> str:
        """Translate a list of containing zones into a severity tag."""
        zones = list(zones)
        if any(z.category == "mpa" for z in zones):
            return "CRITICAL"
        if any(z.category == "buffer_zone" for z in zones):
            return "SUSPICIOUS"
        if any(z.category == "penguin_buffer" for z in zones):
            return "SUSPICIOUS"
        if any(z.category == "fishery_subarea" for z in zones):
            return "FISHING_ZONE"
        return "OPEN_WATER"
