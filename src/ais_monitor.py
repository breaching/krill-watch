"""AIS gap detection and severity classification.

Given a list of GFW gap events for a vessel, classify each as ``NORMAL``,
``SUSPICIOUS``, or ``CRITICAL`` based on duration and geographic location
relative to the Southern Ocean and protected zones.

Severity rules:
    - NORMAL    : gap shorter than ``suspicious_hours`` *or* outside the
                  Southern Ocean envelope.
    - SUSPICIOUS: gap >= ``suspicious_hours`` inside the Southern Ocean.
    - CRITICAL  : gap >= ``critical_hours`` inside an MPA / penguin buffer
                  zone.
"""
from __future__ import annotations

import json
import logging
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Literal

from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry

logger = logging.getLogger(__name__)

Severity = Literal["NORMAL", "SUSPICIOUS", "CRITICAL"]

SOUTHERN_OCEAN_BBOX = (-78.0, -90.0, -45.0, -20.0)  # (minLat, minLon, maxLat, maxLon)


@dataclass
class GapAlert:
    """A classified AIS gap event."""

    vessel_name: str
    vessel_mmsi: str | None
    vessel_imo: str | None
    start: datetime
    end: datetime
    duration_hours: float
    start_lat: float | None
    start_lon: float | None
    end_lat: float | None
    end_lon: float | None
    severity: Severity
    zones_entered: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "vessel_name": self.vessel_name,
            "vessel_mmsi": self.vessel_mmsi,
            "vessel_imo": self.vessel_imo,
            "start": self.start.isoformat(),
            "end": self.end.isoformat(),
            "duration_hours": round(self.duration_hours, 2),
            "start_lat": self.start_lat,
            "start_lon": self.start_lon,
            "end_lat": self.end_lat,
            "end_lon": self.end_lon,
            "severity": self.severity,
            "zones_entered": self.zones_entered,
        }


def _load_zones(path: str | Path) -> dict[str, list[BaseGeometry]]:
    """Load CCAMLR zones, grouped by category, as Shapely geometries."""
    p = Path(path)
    with p.open("r", encoding="utf-8") as fh:
        gj = json.load(fh)

    by_category: dict[str, list[BaseGeometry]] = {}
    for feat in gj.get("features", []):
        cat = feat.get("properties", {}).get("category", "other")
        by_category.setdefault(cat, []).append(shape(feat["geometry"]))
    return by_category


def _in_bbox(lat: float | None, lon: float | None,
             bbox: tuple[float, float, float, float]) -> bool:
    """True if (lat, lon) falls within the bbox; False if either is missing."""
    if lat is None or lon is None:
        return False
    min_lat, min_lon, max_lat, max_lon = bbox
    return (min_lat <= lat <= max_lat) and (min_lon <= lon <= max_lon)


def _zones_at(lat: float | None, lon: float | None,
              zones: dict[str, list[BaseGeometry]]) -> list[str]:
    """Return categories whose polygons contain the point."""
    if lat is None or lon is None:
        return []
    pt = Point(lon, lat)
    hit: list[str] = []
    for category, geoms in zones.items():
        if any(g.contains(pt) for g in geoms):
            hit.append(category)
    return hit


def _parse_event_position(ev: dict[str, Any], side: str) -> tuple[float | None, float | None]:
    """Pull (lat, lon) from a GFW event payload.

    GFW v3 events expose a flat top-level ``position`` (single point, midway
    through the event); start/end are ISO timestamps, not objects. Older or
    nested shapes are tolerated as a fallback.
    """
    # Flat v3 schema (current).
    pos = ev.get("position")
    if isinstance(pos, dict) and pos.get("lat") is not None:
        return pos.get("lat"), pos.get("lon")
    # Some events expose a bounding box; use one corner.
    bbox = ev.get("boundingBox")
    if isinstance(bbox, list) and len(bbox) == 4:
        # boundingBox = [min_lon, min_lat, max_lon, max_lat]
        return (bbox[1] if side == "start" else bbox[3]), (bbox[0] if side == "start" else bbox[2])
    # Legacy nested schema.
    side_obj = ev.get(side) if isinstance(ev.get(side), dict) else None
    if side_obj:
        nested_pos = side_obj.get("position")
        if isinstance(nested_pos, dict):
            return nested_pos.get("lat"), nested_pos.get("lon")
    return ev.get(f"{side}_lat"), ev.get(f"{side}_lon")


def _parse_event_time(ev: dict[str, Any], side: str) -> datetime | None:
    """Parse a GFW event timestamp.

    v3 schema: ``ev["start"]`` / ``ev["end"]`` are ISO 8601 strings.
    Legacy:   ``ev[side]["time"]`` was a nested object.
    """
    raw = ev.get(side)
    if isinstance(raw, dict):
        raw = raw.get("time") or raw.get("timestamp")
    if not raw:
        return None
    try:
        return datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
    except ValueError:
        return None


def classify_gap(
    event: dict[str, Any],
    *,
    vessel_name: str,
    vessel_mmsi: str | None,
    vessel_imo: str | None,
    zones: dict[str, list[BaseGeometry]],
    suspicious_hours: float = 6.0,
    critical_hours: float = 24.0,
) -> GapAlert | None:
    """Classify a single GFW gap event.

    Returns ``None`` if the event lacks the timestamps needed to score it.
    """
    start = _parse_event_time(event, "start")
    end = _parse_event_time(event, "end")
    if not (start and end):
        return None

    duration_h = (end - start).total_seconds() / 3600.0
    s_lat, s_lon = _parse_event_position(event, "start")
    e_lat, e_lon = _parse_event_position(event, "end")

    in_southern = (
        _in_bbox(s_lat, s_lon, SOUTHERN_OCEAN_BBOX)
        or _in_bbox(e_lat, e_lon, SOUTHERN_OCEAN_BBOX)
    )

    zones_hit: list[str] = []
    for lat, lon in [(s_lat, s_lon), (e_lat, e_lon)]:
        zones_hit.extend(_zones_at(lat, lon, zones))
    zones_hit = sorted(set(zones_hit))

    severity: Severity = "NORMAL"
    if duration_h >= critical_hours and any(c in zones_hit for c in ("mpa", "buffer_zone")):
        severity = "CRITICAL"
    elif duration_h >= suspicious_hours and in_southern:
        severity = "SUSPICIOUS"

    return GapAlert(
        vessel_name=vessel_name,
        vessel_mmsi=vessel_mmsi,
        vessel_imo=vessel_imo,
        start=start,
        end=end,
        duration_hours=duration_h,
        start_lat=s_lat,
        start_lon=s_lon,
        end_lat=e_lat,
        end_lon=e_lon,
        severity=severity,
        zones_entered=zones_hit,
    )


def analyse_gaps(
    events: Iterable[dict[str, Any]],
    *,
    vessel_name: str,
    vessel_mmsi: str | None = None,
    vessel_imo: str | None = None,
    zones_path: str | Path = "config/ccamlr_areas.geojson",
    suspicious_hours: float = 6.0,
    critical_hours: float = 24.0,
) -> list[GapAlert]:
    """Classify a list of gap events for one vessel.

    Returns alerts sorted newest-first.
    """
    zones = _load_zones(zones_path)
    alerts: list[GapAlert] = []
    for ev in events:
        a = classify_gap(
            ev,
            vessel_name=vessel_name,
            vessel_mmsi=vessel_mmsi,
            vessel_imo=vessel_imo,
            zones=zones,
            suspicious_hours=suspicious_hours,
            critical_hours=critical_hours,
        )
        if a is not None:
            alerts.append(a)
    alerts.sort(key=lambda a: a.start, reverse=True)
    return alerts
