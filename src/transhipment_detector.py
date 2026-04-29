"""Multi-signal scorer for suspect transhipments in the CCAMLR Convention Area.

This module is the heart of the weekly Transhipment Review (livrable principal
CPWF). It takes GFW encounter events and produces a deterministic, auditable
score per encounter, surfacing FLAGGED (>=0.50) and CRITICAL (>=0.75) cases
for analyst review.

Method (per concept doc, validated 2026-04-28):

* **Necessary conditions** — an encounter is in scope iff:
    1. duration >= 2 h (defensive — GFW filters this already)
    2. position lies inside the CCAMLR Convention Area (point-in-polygon)

* **Six aggravating signals**, summed into a 0.0-0.90 score:
    | id                       | weight | what it codes                                 |
    | reefer_not_authorized    |  0.25  | counterparty absent from CM 10-09 list        |
    | ais_gap                  |  0.20  | one vessel went dark during the encounter     |
    | iuu_or_sanctioned        |  0.20  | A or B on CCAMLR-IUU / OFAC / EU / UK         |
    | outside_authorized_zone  |  0.15  | position outside CM 10-09 transhipment zones  |
    | foc_flag                 |  0.05  | A or B flies an ITF flag of convenience       |
    | duration_long            |  0.05  | encounter > 6 h                               |

* **Tiers**: NORMAL < 0.50 <= FLAGGED < 0.75 <= CRITICAL.

* **Section partition**: encounters where any vessel matches a krill operator
  (config/krill_operators.json) are routed to Section 1 of the report; the
  rest are Section 2 (CCAMLR Area background).

Defendability: every signal cites a Conservation Measure or public source.
The output is investigative leads, not judicial evidence.
"""
from __future__ import annotations

import json
import logging
import os
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import asdict, dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from .reefer_watch import extract_counterparty
from .sanctions_client import OpenSanctionsClient
from .watchlist import Watchlist

try:
    from server.zones import ZoneIndex  # type: ignore
except Exception:  # pragma: no cover
    ZoneIndex = None  # type: ignore

logger = logging.getLogger(__name__)

# ---------- Weights (calibration v0.4.2) -------------------------------------

WEIGHT_REEFER_NOT_AUTHORIZED = 0.25
WEIGHT_AIS_GAP = 0.20
WEIGHT_IUU_OR_SANCTIONED = 0.20
WEIGHT_OUTSIDE_AUTHORIZED_ZONE = 0.15
WEIGHT_FOC_FLAG = 0.05
WEIGHT_DURATION_LONG = 0.05

SCORE_CAP = 0.90
TIER_FLAGGED = 0.50
TIER_CRITICAL = 0.75
DURATION_LONG_HOURS = 6.0
MIN_DURATION_HOURS = 2.0
CALIBRATION_VERSION = "v0.4.2"


# ---------- Types ------------------------------------------------------------


@dataclass
class Signal:
    """One of the six aggravating signals — triggered or not, always recorded."""

    id: str
    label: str
    weight: float
    triggered: bool
    raw_value: Any = None
    source_ref: str = ""
    source_url: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class VesselRef:
    name: str | None
    imo: str | None = None
    mmsi: str | None = None
    flag: str | None = None
    role: str | None = None  # "trawler" | "reefer" | "support" | "unknown"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class ScoredEncounter:
    encounter_id: str
    start_utc: datetime
    end_utc: datetime
    duration_h: float
    lat: float | None
    lon: float | None
    subarea: str | None
    vessel_a: VesselRef
    vessel_b: VesselRef
    is_krill_priority: bool
    krill_operator_ids: list[str]
    signals: list[Signal]
    score: float
    tier: str  # "NORMAL" | "FLAGGED" | "CRITICAL"
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "encounter_id": self.encounter_id,
            "start_utc": self.start_utc.isoformat() if self.start_utc else None,
            "end_utc": self.end_utc.isoformat() if self.end_utc else None,
            "duration_h": round(self.duration_h, 2),
            "lat": self.lat,
            "lon": self.lon,
            "subarea": self.subarea,
            "vessel_a": self.vessel_a.to_dict(),
            "vessel_b": self.vessel_b.to_dict(),
            "is_krill_priority": self.is_krill_priority,
            "krill_operator_ids": list(self.krill_operator_ids),
            "signals": [s.to_dict() for s in self.signals],
            "score": round(self.score, 3),
            "tier": self.tier,
            "notes": list(self.notes),
        }


# ---------- Loaders ----------------------------------------------------------


def _load_json(path: str | Path) -> dict[str, Any]:
    p = Path(path)
    if not p.exists():
        logger.warning("transhipment_detector: missing %s — empty payload", p)
        return {}
    with p.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _norm(value: str | None) -> str:
    return (value or "").strip().casefold()


def _index_krill_operators(data: dict[str, Any]) -> dict[str, str]:
    """Map IMO -> operator id (e.g. 'aker-biomarine'). Vessels without IMO are skipped."""
    index: dict[str, str] = {}
    for op in data.get("operators") or []:
        op_id = op.get("id") or op.get("name") or "unknown"
        for v in op.get("vessels") or []:
            imo = _norm(v.get("imo"))
            if imo:
                index[imo] = op_id
    return index


def _load_foc_flags(data: dict[str, Any]) -> set[str]:
    """Build a normalised set of FOC tokens — names and ISO codes — for fast lookup."""
    tokens: set[str] = set()
    for f in data.get("flags") or []:
        for key in ("name", "iso2", "iso3"):
            v = f.get(key)
            if v:
                tokens.add(_norm(v))
    return tokens


def _load_authorized_reefer_imos(data: dict[str, Any]) -> set[str]:
    """Set of IMOs authorised under CM 10-09. Empty until dataset is populated."""
    out: set[str] = set()
    for r in data.get("reefers") or []:
        imo = _norm(r.get("imo"))
        if imo:
            out.add(imo)
    return out


def _load_ofac_vessel_imos(data: dict[str, Any]) -> set[str]:
    out: set[str] = set()
    for v in data.get("vessels") or []:
        imo = _norm(v.get("imo"))
        if imo:
            out.add(imo)
    return out


# ---------- Helpers ----------------------------------------------------------


def _parse_iso(value: Any) -> datetime | None:
    """Parse an ISO-8601 timestamp, returning a UTC-aware datetime."""
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    s = str(value).replace("Z", "+00:00")
    try:
        return datetime.fromisoformat(s)
    except ValueError:
        return None


def _gap_overlaps(gap: dict[str, Any], start: datetime, end: datetime) -> bool:
    g_start = _parse_iso(gap.get("start"))
    g_end = _parse_iso(gap.get("end"))
    if g_start is None or g_end is None:
        return False
    return g_start <= end and g_end >= start


def _polar_night_note(start: datetime, lat: float | None) -> bool:
    """True iff timestamp falls inside a polar-night-prone window.

    The doc concept retired the 'night encounter' signal because mid-winter at
    CCAMLR latitudes is dark 24h/day — a 'night encounter' there is not
    discriminating. We surface this as an annotation, not a score input.
    """
    if lat is None or lat > -55.0:
        return False
    if start is None:
        return False
    return start.month in (5, 6, 7, 8) or (start.hour >= 21 or start.hour < 4)


# ---------- Detector --------------------------------------------------------


class TranshipmentDetector:
    """Stateless scorer — load reference data once, call score_event() per event."""

    def __init__(
        self,
        *,
        krill_operators_path: str | Path = "config/krill_operators.json",
        watchlist: Watchlist | None = None,
        foc_flags_path: str | Path = "config/foc_flags.json",
        auth_reefers_path: str | Path = "config/ccamlr_transhipment_authorized.json",
        ofac_path: str | Path = "config/ofac_fishing_sanctions.json",
        zones: ZoneIndex | None = None,
        sanctions_client: OpenSanctionsClient | None = None,
    ) -> None:
        self.krill_operators = _load_json(krill_operators_path)
        self.krill_imo_index = _index_krill_operators(self.krill_operators)
        self.watchlist = watchlist or Watchlist()
        self.foc_flags = _load_foc_flags(_load_json(foc_flags_path))
        self.auth_reefers_data = _load_json(auth_reefers_path)
        self.auth_reefer_imos = _load_authorized_reefer_imos(self.auth_reefers_data)
        self.ofac_data = _load_json(ofac_path)
        self.ofac_vessel_imos = _load_ofac_vessel_imos(self.ofac_data)
        self.zones = zones  # ZoneIndex or None — caller injects when available
        # Optional OpenSanctions enrichment. When provided, the detector
        # augments the legacy local-list lookup with live OpenSanctions
        # matches (cached 24 h on disk). Failures fall through to local.
        self.sanctions_client = sanctions_client

    # -- Per-signal evaluation ------------------------------------------------

    def _signal_reefer_not_authorized(self, vessel_b: VesselRef) -> Signal:
        """Triggered when counterparty IMO is not on the CM 10-09 authorised list.

        When the authorised list is empty (stub state), the signal is triggered
        by default — the report adds a banner indicating scores are upper bounds.
        """
        b_imo = _norm(vessel_b.imo)
        # Stub state: triggered by default, with explicit raw_value note.
        if not self.auth_reefer_imos:
            return Signal(
                id="reefer_not_authorized",
                label="Reefer not on CCAMLR-authorised list",
                weight=WEIGHT_REEFER_NOT_AUTHORIZED,
                triggered=True,
                raw_value={
                    "list_state": "stub",
                    "counterparty_imo": vessel_b.imo,
                    "note": "CCAMLR transhipment-authorised list not yet populated",
                },
                source_ref="CM 10-09",
                source_url="https://cm.ccamlr.org/en/measure-10-09-2022",
            )
        triggered = bool(b_imo) and b_imo not in self.auth_reefer_imos
        return Signal(
            id="reefer_not_authorized",
            label="Reefer not on CCAMLR-authorised list",
            weight=WEIGHT_REEFER_NOT_AUTHORIZED,
            triggered=triggered,
            raw_value={"counterparty_imo": vessel_b.imo, "list_size": len(self.auth_reefer_imos)},
            source_ref="CM 10-09",
            source_url="https://cm.ccamlr.org/en/measure-10-09-2022",
        )

    def _signal_ais_gap(
        self,
        a_gaps: list[dict[str, Any]],
        b_gaps: list[dict[str, Any]],
        start: datetime,
        end: datetime,
    ) -> Signal:
        a_overlaps = [g for g in a_gaps if _gap_overlaps(g, start, end)]
        b_overlaps = [g for g in b_gaps if _gap_overlaps(g, start, end)]
        triggered = bool(a_overlaps or b_overlaps)
        return Signal(
            id="ais_gap",
            label="AIS gap on at least one vessel during encounter",
            weight=WEIGHT_AIS_GAP,
            triggered=triggered,
            raw_value={
                "vessel_a_gaps": len(a_overlaps),
                "vessel_b_gaps": len(b_overlaps),
            },
            source_ref="GFW gaps API",
            source_url="https://globalfishingwatch.org/our-apis/documentation",
        )

    def _signal_iuu_or_sanctioned(self, vessel_a: VesselRef, vessel_b: VesselRef) -> Signal:
        hits_a = self.watchlist.check(imo=vessel_a.imo, name=vessel_a.name)
        hits_b = self.watchlist.check(imo=vessel_b.imo, name=vessel_b.name)
        # OFAC fishing sanctions vessel-level lookup (when populated).
        if vessel_a.imo and _norm(vessel_a.imo) in self.ofac_vessel_imos:
            hits_a.append(_synthetic_hit("vessel_a", "OFAC-FISHING-2022", vessel_a.imo))
        if vessel_b.imo and _norm(vessel_b.imo) in self.ofac_vessel_imos:
            hits_b.append(_synthetic_hit("vessel_b", "OFAC-FISHING-2022", vessel_b.imo))
        # OpenSanctions enrichment (free + open API, 24 h disk cache). We
        # call it via the sync entry point so this signal stays usable from
        # the synchronous CLI report path. Failures degrade to local-only.
        opensanctions_hits: list[dict[str, Any]] = []
        if self.sanctions_client is not None:
            for vessel_label, vessel_ref, dest in (
                ("vessel_a", vessel_a, hits_a),
                ("vessel_b", vessel_b, hits_b),
            ):
                try:
                    matches = self.sanctions_client.match_vessel_sync(
                        imo=vessel_ref.imo,
                        name=vessel_ref.name,
                        flag=vessel_ref.flag,
                    )
                except Exception as exc:  # noqa: BLE001 — never block scoring
                    logger.debug(
                        "opensanctions sync match raised for %s: %s", vessel_label, exc
                    )
                    matches = []
                for m in matches:
                    dest.append(m.to_watchlist_hit())
                    opensanctions_hits.append(
                        {
                            "vessel": vessel_label,
                            "entity_id": m.entity_id,
                            "score": round(m.score, 3),
                            "datasets": list(m.datasets),
                            "topics": list(m.topics),
                            "source_url": m.source_url,
                        }
                    )
        triggered = bool(hits_a or hits_b)
        return Signal(
            id="iuu_or_sanctioned",
            label="Vessel A or B on CCAMLR-IUU / OFAC / EU / UK / OpenSanctions",
            weight=WEIGHT_IUU_OR_SANCTIONED,
            triggered=triggered,
            raw_value={
                "vessel_a_hits": [h.to_dict() for h in hits_a],
                "vessel_b_hits": [h.to_dict() for h in hits_b],
                "opensanctions_hits": opensanctions_hits,
            },
            source_ref="CM 10-06, CM 10-07 / OFAC SDN / EU IUU / UK / OpenSanctions",
            source_url="https://www.opensanctions.org/",
        )

    def _signal_outside_authorized_zone(self, lat: float | None, lon: float | None) -> Signal:
        """Triggered when position is not inside any 'transhipment_authorized' polygon.

        We do not yet ship CM 10-09 zone polygons — the GeoJSON has no
        ``transhipment_authorized`` category. Until that's populated, the
        signal is triggered by default; the report flags this as a known gap.
        """
        zone_state = "no_zones_data"
        triggered = True
        zone_names: list[str] = []
        if self.zones is not None and lat is not None and lon is not None:
            here = self.zones.at(lat, lon)
            zone_names = [z.id for z in here]
            authorised = [z for z in here if z.category == "transhipment_authorized"]
            if any(z.category == "transhipment_authorized" for z in self.zones.zones):
                zone_state = "evaluated"
                triggered = not authorised
            else:
                zone_state = "no_authorised_polygons_in_geojson"
                triggered = True
        return Signal(
            id="outside_authorized_zone",
            label="Position outside CCAMLR-authorised transhipment zones",
            weight=WEIGHT_OUTSIDE_AUTHORIZED_ZONE,
            triggered=triggered,
            raw_value={
                "zone_state": zone_state,
                "containing_zones": zone_names,
                "lat": lat,
                "lon": lon,
            },
            source_ref="CM 10-09",
            source_url="https://cm.ccamlr.org/en/measure-10-09-2022",
        )

    def _signal_foc_flag(self, vessel_a: VesselRef, vessel_b: VesselRef) -> Signal:
        a_flag_norm = _norm(vessel_a.flag)
        b_flag_norm = _norm(vessel_b.flag)
        a_match = a_flag_norm in self.foc_flags if a_flag_norm else False
        b_match = b_flag_norm in self.foc_flags if b_flag_norm else False
        return Signal(
            id="foc_flag",
            label="At least one vessel flies an ITF flag of convenience",
            weight=WEIGHT_FOC_FLAG,
            triggered=a_match or b_match,
            raw_value={
                "vessel_a_flag": vessel_a.flag,
                "vessel_a_match": a_match,
                "vessel_b_flag": vessel_b.flag,
                "vessel_b_match": b_match,
            },
            source_ref="ITF FOC list",
            source_url="https://www.itfglobal.org/en/sector/seafarers/flags-of-convenience",
        )

    def _signal_duration_long(self, duration_h: float) -> Signal:
        return Signal(
            id="duration_long",
            label=f"Encounter longer than {DURATION_LONG_HOURS:.0f} h",
            weight=WEIGHT_DURATION_LONG,
            triggered=duration_h > DURATION_LONG_HOURS,
            raw_value={"duration_h": round(duration_h, 2)},
            source_ref="GFW encounter timestamps",
            source_url="",
        )

    # -- Subarea + krill priority --------------------------------------------

    def _resolve_subarea(self, lat: float | None, lon: float | None) -> str | None:
        if self.zones is None or lat is None or lon is None:
            return None
        for z in self.zones.at(lat, lon):
            if z.category == "fishery_subarea":
                return z.id
        return None

    def _is_in_convention_area(self, lat: float | None, lon: float | None) -> bool:
        if self.zones is None or lat is None or lon is None:
            return False
        for z in self.zones.at(lat, lon):
            if z.category in ("convention_area", "fishery_subarea", "mpa", "buffer_zone", "penguin_buffer"):
                return True
        return False

    def _krill_priority(self, vessel_a: VesselRef, vessel_b: VesselRef) -> tuple[bool, list[str]]:
        ids: list[str] = []
        for v in (vessel_a, vessel_b):
            imo = _norm(v.imo)
            if imo and imo in self.krill_imo_index:
                ids.append(self.krill_imo_index[imo])
        return bool(ids), ids

    # -- Public scoring entry point ------------------------------------------

    def score_event(
        self,
        event: dict[str, Any],
        *,
        vessel_a: VesselRef,
        vessel_a_gaps: Iterable[dict[str, Any]] | None = None,
        vessel_b_gaps: Iterable[dict[str, Any]] | None = None,
    ) -> ScoredEncounter | None:
        """Score one GFW encounter event. Returns None if the encounter is filtered out.

        ``vessel_a`` is the queried vessel (caller knows it from the GFW request).
        ``vessel_b`` (counterparty) is extracted from the event itself.
        """
        start = _parse_iso(event.get("start"))
        end = _parse_iso(event.get("end"))
        if not start or not end:
            return None
        duration_h = (end - start).total_seconds() / 3600.0
        if duration_h < MIN_DURATION_HOURS:
            return None

        pos = event.get("position") or {}
        lat = pos.get("lat") if isinstance(pos, dict) else None
        lon = pos.get("lon") if isinstance(pos, dict) else None

        # Necessary condition 2: in the Convention Area.
        if not self._is_in_convention_area(lat, lon):
            return None

        # Build vessel B from event counterparty.
        cp = extract_counterparty(event) or {}
        vessel_b = VesselRef(
            name=cp.get("name"),
            imo=cp.get("imo"),
            mmsi=cp.get("ssvid"),
            flag=cp.get("flag"),
            role=None,
        )

        # Krill priority partition.
        is_priority, op_ids = self._krill_priority(vessel_a, vessel_b)

        # Compute the six signals.
        signals = [
            self._signal_reefer_not_authorized(vessel_b),
            self._signal_ais_gap(
                list(vessel_a_gaps or []),
                list(vessel_b_gaps or []),
                start,
                end,
            ),
            self._signal_iuu_or_sanctioned(vessel_a, vessel_b),
            self._signal_outside_authorized_zone(lat, lon),
            self._signal_foc_flag(vessel_a, vessel_b),
            self._signal_duration_long(duration_h),
        ]
        score = sum(s.weight for s in signals if s.triggered)
        score = min(score, SCORE_CAP)
        tier = (
            "CRITICAL" if score >= TIER_CRITICAL
            else "FLAGGED" if score >= TIER_FLAGGED
            else "NORMAL"
        )

        notes: list[str] = []
        if not self.auth_reefer_imos:
            notes.append(
                "CCAMLR transhipment-authorized list not yet compiled — "
                "reefer_not_authorized signal triggered by default."
            )
        if _polar_night_note(start, lat):
            notes.append(
                "Polar night season — UTC timestamp non-discriminating, "
                "see methodology."
            )
        if is_priority and len(set(op_ids)) == 1 and len(op_ids) == 2:
            notes.append(
                "Both vessels operated by the same krill operator "
                f"({op_ids[0]}) — likely intra-fleet logistics."
            )

        encounter_id = (
            event.get("id")
            or event.get("eventId")
            or f"{vessel_a.imo or vessel_a.mmsi or 'A'}-{vessel_b.imo or vessel_b.mmsi or 'B'}-{start.isoformat()}"
        )

        return ScoredEncounter(
            encounter_id=str(encounter_id),
            start_utc=start,
            end_utc=end,
            duration_h=duration_h,
            lat=lat,
            lon=lon,
            subarea=self._resolve_subarea(lat, lon),
            vessel_a=vessel_a,
            vessel_b=vessel_b,
            is_krill_priority=is_priority,
            krill_operator_ids=sorted(set(op_ids)),
            signals=signals,
            score=score,
            tier=tier,
            notes=notes,
        )

    def score_events(
        self,
        events: list[dict[str, Any]],
        *,
        vessel_a: VesselRef,
        vessel_a_gaps: Iterable[dict[str, Any]] | None = None,
        b_gaps_lookup: Callable[[str], list[dict[str, Any]]] | None = None,
    ) -> list[ScoredEncounter]:
        """Score a batch of encounters for a single primary vessel.

        ``b_gaps_lookup``: optional callable that, given a counterparty vessel id,
        returns AIS gap events for that vessel. If not provided, vessel B gaps
        are treated as empty (signal still fires from vessel A gaps alone if any).
        """
        out: list[ScoredEncounter] = []
        a_gaps_list = list(vessel_a_gaps or [])
        for ev in events:
            cp = extract_counterparty(ev) or {}
            b_id = cp.get("id") or cp.get("ssvid") or cp.get("imo")
            b_gaps = b_gaps_lookup(b_id) if (b_gaps_lookup and b_id) else []
            scored = self.score_event(
                ev,
                vessel_a=vessel_a,
                vessel_a_gaps=a_gaps_list,
                vessel_b_gaps=b_gaps,
            )
            if scored is not None:
                out.append(scored)
        # Stable order: (start, encounter_id) ascending.
        out.sort(key=lambda s: (s.start_utc, s.encounter_id))
        return out


# ---------- Internal helpers -------------------------------------------------


def _synthetic_hit(_label: str, list_name: str, imo: str) -> Any:
    """Lightweight WatchlistHit-like object for OFAC vessel-IMO matches."""
    from .watchlist import WatchlistHit
    return WatchlistHit(
        list_name=list_name,
        record_name=f"OFAC-listed vessel {imo}",
        severity="CRITICAL",
        reason="OFAC SDN designation 2022-12-09 (Pingtan/Dalian fishing IUU)",
        matched_field="imo",
        matched_value=imo,
    )


# ---------- Aggregation helpers used by the report --------------------------


def partition_by_section(
    encounters: list[ScoredEncounter],
) -> tuple[list[ScoredEncounter], list[ScoredEncounter], list[ScoredEncounter]]:
    """Split scored encounters into (krill_priority, ccamlr_area, below_threshold).

    Sections 1 and 2 only include encounters with score >= TIER_FLAGGED.
    Section 3 (below_threshold) lists everything under the threshold for
    transparency — it proves the scorer did consider them.
    """
    krill: list[ScoredEncounter] = []
    area: list[ScoredEncounter] = []
    below: list[ScoredEncounter] = []
    for enc in encounters:
        if enc.score < TIER_FLAGGED:
            below.append(enc)
        elif enc.is_krill_priority:
            krill.append(enc)
        else:
            area.append(enc)
    # Within each surfaced section, CRITICAL first then by score desc.
    krill.sort(key=lambda e: (-e.score, e.start_utc))
    area.sort(key=lambda e: (-e.score, e.start_utc))
    return krill, area, below


def summarise(encounters: list[ScoredEncounter]) -> dict[str, Any]:
    """Roll up totals + which krill operators / IUU vessels appeared."""
    counts = {"scanned": len(encounters), "flagged": 0, "critical": 0, "below_threshold": 0}
    operators_touched: set[str] = set()
    iuu_appearances: set[str] = set()
    for enc in encounters:
        if enc.tier == "CRITICAL":
            counts["critical"] += 1
            counts["flagged"] += 1
        elif enc.tier == "FLAGGED":
            counts["flagged"] += 1
        else:
            counts["below_threshold"] += 1
        for op in enc.krill_operator_ids:
            operators_touched.add(op)
        for s in enc.signals:
            if s.id == "iuu_or_sanctioned" and s.triggered:
                raw = s.raw_value or {}
                for hit in (raw.get("vessel_a_hits") or []) + (raw.get("vessel_b_hits") or []):
                    if hit.get("record_name"):
                        iuu_appearances.add(hit["record_name"])
    return {
        "counts": counts,
        "operators_touched": sorted(operators_touched),
        "iuu_appearances": sorted(iuu_appearances),
        "calibration_version": CALIBRATION_VERSION,
    }


def env_git_sha() -> str:
    """Return short git SHA from env, or 'unknown'. Used for report headers."""
    return os.getenv("KRILL_WATCH_GIT_SHA", "unknown")[:8]


# ---------- Shared pipeline helper (CLI + HTTP endpoint) --------------------


async def score_fleet_window_async(
    detector: TranshipmentDetector,
    vessels: Iterable[Any],
    *,
    search_vessel: Callable[..., Awaitable[list[dict[str, Any]]]],
    get_encounters: Callable[[str, datetime, datetime], Awaitable[list[dict[str, Any]]]],
    get_ais_gaps: Callable[[str, datetime, datetime], Awaitable[list[dict[str, Any]]]],
    since: datetime,
    until: datetime,
    skip_friendly: bool = True,
) -> list[ScoredEncounter]:
    """Resolve GFW vessel ids, fetch encounters + gaps, score them, dedup.

    The function takes plain async callables (not a GFWClient instance) so it
    can be reused both from the CLI and from a FastAPI endpoint without
    pulling the full client class hierarchy into transhipment_detector's
    import graph. Vessel objects only need ``.name``, ``.imo``, ``.mmsi``,
    ``.flag``, and (optionally) ``.friendly`` attributes — the krill-fleet
    Vessel and any duck-typed substitute work.
    """
    out: list[ScoredEncounter] = []
    seen_encounter_ids: set[str] = set()

    for vessel in vessels:
        if skip_friendly and getattr(vessel, "friendly", False):
            continue
        imo = getattr(vessel, "imo", None)
        mmsi = getattr(vessel, "mmsi", None)
        if not (imo or mmsi):
            continue

        vessel_id: str | None = None
        try:
            if imo:
                hits = await search_vessel(imo=imo)
                if hits:
                    vessel_id = hits[0].get("id") or hits[0].get("vesselId")
            if not vessel_id and mmsi:
                hits = await search_vessel(mmsi=mmsi)
                if hits:
                    vessel_id = hits[0].get("id") or hits[0].get("vesselId")
        except Exception as exc:  # noqa: BLE001
            logger.debug("vessel id lookup failed for %s: %s", getattr(vessel, "name", "?"), exc)
        if not vessel_id:
            continue

        vessel_a = VesselRef(
            name=getattr(vessel, "name", None),
            imo=imo,
            mmsi=mmsi,
            flag=getattr(vessel, "flag", None),
        )
        try:
            events = await get_encounters(vessel_id, since, until)
            gaps = await get_ais_gaps(vessel_id, since, until)
        except Exception as exc:  # noqa: BLE001
            logger.warning(
                "transhipment pipeline: GFW fetch failed for %s (%s)",
                getattr(vessel, "name", "?"),
                exc,
            )
            continue

        scored = detector.score_events(events, vessel_a=vessel_a, vessel_a_gaps=gaps)
        for enc in scored:
            if enc.encounter_id not in seen_encounter_ids:
                seen_encounter_ids.add(enc.encounter_id)
                out.append(enc)

    out.sort(key=lambda s: (s.start_utc, s.encounter_id))
    return out
