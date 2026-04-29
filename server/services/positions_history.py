"""Historical positions service for the timeline scrubber (P2-T03/T04).

Exposes :func:`get_positions_history`, a pure function over the existing
``Store`` + ``ZoneIndex`` services. Responsible for:

* Resolving a vessel slug to its MMSI (via ``vessel_status``).
* Pulling the AIS track for the requested window.
* Downsampling to one point per ``downsample_minutes`` window when the raw
  series exceeds 1000 points (the front-end scrubber + trail can't usefully
  draw more than that on a 30-day view anyway).
* Tagging each point with an instantaneous severity tier (CRITICAL /
  SUSPICIOUS / WATCH / NORMAL) derived from zone membership at that point
  and the local AIS-gap state.
* Pulling the relevant key events (ZONE_ENTERED / ZONE_LEFT / AIS_GAP_OPENED
  / AIS_GAP_CLOSED / SEVERITY_CHANGED) on the same window so the scrubber
  can render markers without a second round-trip.

Output schema matches the contract in
``docs/superpowers/specs/2026-04-28-krill-refonte/phase-2-historique/P2-T01-backend-positions-endpoint.md``.
"""
from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from server.store import Store
from server.zones import ZoneIndex, Zone

# Window during which an AIS gap (no observations) is considered "suspicious"
# at the per-point severity level. Mirrors GAP_SUSPICIOUS_HOURS used by the
# live worker so historical and live views agree.
GAP_SUSPICIOUS_SECONDS = 6 * 3600

DEFAULT_DAYS = 30
DEFAULT_DOWNSAMPLE_MINUTES = 15
DOWNSAMPLE_THRESHOLD = 1000  # raw points beyond which we collapse to buckets


@dataclass
class HistoryPoint:
    ts: str
    lat: float
    lon: float
    sog: float | None
    cog: float | None
    severity: str  # CRITICAL | SUSPICIOUS | WATCH | NORMAL
    in_zones: list[str] = field(default_factory=list)
    ais_gap_open: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "ts": self.ts,
            "lat": self.lat,
            "lon": self.lon,
            "sog": self.sog,
            "cog": self.cog,
            "severity": self.severity,
            "in_zones": self.in_zones,
            "ais_gap_open": self.ais_gap_open,
        }


@dataclass
class HistoryEvent:
    ts: str
    type: str
    zone: str | None = None
    severity: str | None = None
    detail: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {"ts": self.ts, "type": self.type}
        if self.zone is not None:
            out["zone"] = self.zone
        if self.severity is not None:
            out["severity"] = self.severity
        if self.detail:
            out["detail"] = self.detail
        return out


@dataclass
class PositionsHistory:
    vessel: dict[str, str | None]
    range: dict[str, Any]
    downsample: str | None  # human-readable label, e.g. "15min" or None
    positions: list[HistoryPoint]
    events: list[HistoryEvent]

    def to_dict(self) -> dict[str, Any]:
        return {
            "vessel": self.vessel,
            "range": self.range,
            "downsample": self.downsample,
            "positions": [p.to_dict() for p in self.positions],
            "events": [e.to_dict() for e in self.events],
        }


# ---------- Severity classification --------------------------------------

# Event types we surface to the scrubber. Anything else stays in the raw
# event log but doesn't get a marker.
_EVENT_TYPES_FOR_SCRUBBER = {
    "ZONE_ENTERED",
    "ZONE_LEFT",
    "AIS_GAP_OPENED",
    "AIS_GAP_CLOSED",
    "SEVERITY_CHANGED",
}


def _severity_for_zones(zones: Iterable[Zone]) -> str:
    """Map a list of containing zones to the spec's severity tier.

    Differs from :meth:`ZoneIndex.severity_for` in that it returns the
    standard frontend tags (CRITICAL / SUSPICIOUS / WATCH / NORMAL) rather
    than the worker's internal labels (FISHING_ZONE / OPEN_WATER).
    """
    z_list = list(zones)
    if any(z.category == "mpa" for z in z_list):
        return "CRITICAL"
    if any(z.category in ("buffer_zone", "penguin_buffer") for z in z_list):
        return "SUSPICIOUS"
    if any(z.category == "fishery_subarea" for z in z_list):
        return "WATCH"
    return "NORMAL"


# ---------- Downsampling -------------------------------------------------


def _downsample_by_bucket(
    points: list[dict[str, Any]],
    downsample_minutes: int,
) -> list[dict[str, Any]]:
    """Collapse a dense track into one representative point per time bucket.

    Each bucket keeps the *latest* observation in that window (consistent with
    "where was the vessel at the end of this 15-minute slot?" — the visual
    intuition for a trail). Skips buckets with no observations.
    """
    if not points:
        return []
    bucket_seconds = downsample_minutes * 60
    by_bucket: dict[int, dict[str, Any]] = {}
    for p in points:
        if not p.get("ts"):
            continue
        # ts is an ISO string; parse to epoch seconds. We coerce to UTC since
        # both the worker and the dashboard speak UTC.
        try:
            dt = datetime.fromisoformat(p["ts"]).replace(tzinfo=UTC)
        except ValueError:
            continue
        bucket = int(dt.timestamp()) // bucket_seconds
        prev = by_bucket.get(bucket)
        if prev is None or p["ts"] > prev["ts"]:
            by_bucket[bucket] = p
    return [by_bucket[k] for k in sorted(by_bucket)]


# ---------- AIS gap derivation -------------------------------------------


def _mark_ais_gaps(
    points: list[dict[str, Any]],
) -> list[bool]:
    """For each point, decide whether the *previous* gap >= 6 h (open here)."""
    flags = [False] * len(points)
    for i in range(1, len(points)):
        try:
            prev_dt = datetime.fromisoformat(points[i - 1]["ts"]).replace(tzinfo=UTC)
            cur_dt = datetime.fromisoformat(points[i]["ts"]).replace(tzinfo=UTC)
        except (KeyError, ValueError):
            continue
        if (cur_dt - prev_dt).total_seconds() >= GAP_SUSPICIOUS_SECONDS:
            flags[i] = True
    return flags


# ---------- Slug resolution ----------------------------------------------


def _resolve_mmsi(store: Store, slug: str) -> tuple[str | None, str | None]:
    """Return (mmsi, vessel_name) for a slug, or (None, None) if unknown."""
    status = store.get_status(slug)
    if not status:
        return None, None
    return status.get("mmsi"), status.get("vessel_name")


# ---------- Public entry point -------------------------------------------


def get_positions_history(
    *,
    store: Store,
    zones: ZoneIndex,
    slug: str,
    days: int = DEFAULT_DAYS,
    downsample_minutes: int = DEFAULT_DOWNSAMPLE_MINUTES,
    now: datetime | None = None,
) -> PositionsHistory | None:
    """Build a vessel's historical positions + scrubber events.

    Returns ``None`` if the slug is unknown (no row in vessel_status). Caller
    is expected to map that to a 404. ``now`` is injectable for tests.
    """
    mmsi, name = _resolve_mmsi(store, slug)
    if mmsi is None:
        return None

    until = now or datetime.now(UTC)
    since = until - timedelta(days=days)

    raw_points = store.track_range(mmsi, since, until)
    use_downsample = len(raw_points) > DOWNSAMPLE_THRESHOLD
    points = (
        _downsample_by_bucket(raw_points, downsample_minutes)
        if use_downsample
        else list(raw_points)
    )

    gap_flags = _mark_ais_gaps(points)

    history_points: list[HistoryPoint] = []
    for idx, p in enumerate(points):
        lat = p.get("lat")
        lon = p.get("lon")
        if lat is None or lon is None:
            continue
        in_zones = zones.at(lat, lon)
        zone_severity = _severity_for_zones(in_zones)
        gap_open = gap_flags[idx]
        # AIS gap escalates an OPEN-WATER point to SUSPICIOUS, but never
        # downgrades CRITICAL. Inside an MPA we keep CRITICAL.
        if gap_open and zone_severity == "NORMAL":
            severity = "SUSPICIOUS"
        else:
            severity = zone_severity
        history_points.append(
            HistoryPoint(
                ts=p["ts"],
                lat=float(lat),
                lon=float(lon),
                sog=p.get("sog_knots"),
                cog=p.get("cog_deg"),
                severity=severity,
                in_zones=[z.id for z in in_zones],
                ais_gap_open=gap_open,
            )
        )

    raw_events = store.recent_events(vessel_slug=slug, limit=500)
    history_events: list[HistoryEvent] = []
    for ev in raw_events:
        if ev.get("event_type") not in _EVENT_TYPES_FOR_SCRUBBER:
            continue
        ev_ts = ev.get("ts")
        if not ev_ts:
            continue
        try:
            ev_dt = datetime.fromisoformat(ev_ts).replace(tzinfo=UTC)
        except ValueError:
            continue
        if ev_dt < since or ev_dt > until:
            continue
        history_events.append(
            HistoryEvent(
                ts=ev_ts,
                type=ev["event_type"],
                zone=ev.get("zone_name") or ev.get("zone_id"),
                severity=ev.get("severity"),
            )
        )
    history_events.sort(key=lambda e: e.ts)

    return PositionsHistory(
        vessel={"slug": slug, "name": name},
        range={
            "from": since.isoformat().replace("+00:00", "Z"),
            "to": until.isoformat().replace("+00:00", "Z"),
            "days": days,
        },
        downsample=f"{downsample_minutes}min" if use_downsample else None,
        positions=history_points,
        events=history_events,
    )
