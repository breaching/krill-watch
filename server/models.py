"""Pydantic response models for the FastAPI surface.

These declarations exist so ``/openapi.json`` carries useful response schemas
that ``openapi-typescript`` can compile into typed TypeScript on the web side.
Every model is configured ``extra='allow'`` so the route handler is free to
return additional debug or transitional fields without tripping FastAPI's
response validation — the goal is documentation, not strict shape enforcement.

Wire them into routes via ``response_model=`` on the corresponding endpoint;
``response_model_exclude_none=False`` is left at the default so ``None``
values stay visible in the JSON (the web client distinguishes
``"last_position": null`` from ``"last_position": absent``).
"""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from src.incidents import Incident as CuratedIncident
from src.incidents import IncidentMetadata as CuratedIncidentMetadata


class _Permissive(BaseModel):
    """Base for response shapes — accepts extra keys without validation errors."""

    model_config = ConfigDict(extra="allow")


# ---------- /api/health ---------------------------------------------------


class GfwCacheStatus(_Permissive):
    has_api_key: bool
    cache_only_mode: bool
    entries: int
    newest_age_seconds: float | None = None
    stale_entries: int


class GfwBlock(_Permissive):
    snapshot_at: str | None = None
    next_refresh_at: str | None = None
    cache: GfwCacheStatus


class AisStreamBlock(_Permissive):
    configured: bool


class BackupBlock(_Permissive):
    last_backup_at: str | None = None
    age_seconds: float | None = None


class HealthResponse(_Permissive):
    status: str
    ts: str
    version: str
    schema_version: int
    ais_stream: AisStreamBlock
    gfw: GfwBlock
    backup: BackupBlock | None = None
    workers_disabled: bool


# ---------- /api/stats ----------------------------------------------------


class StatsResponse(_Permissive):
    fleet_size: int
    tracked: int
    by_severity: dict[str, int]
    in_mpa: int
    in_penguin_buffer: int
    in_ccamlr_subarea: int
    ownership_pending: int
    last_position_seen_at: str | None = None
    gfw_snapshot_at: str | None = None
    generated_at: str


# ---------- /api/vessels --------------------------------------------------


class LastPosition(_Permissive):
    """Last known position for a tracked vessel.

    Backs the ``last_position`` field on both ``/api/vessels`` (summary) and
    ``/api/vessels/{slug}`` (detail). The same shape covers two cases the
    backend already coalesces in ``_vessel_summary``:

    * **AIS ping** — ``lat``/``lon`` from the live AIS feed; ``ts`` set;
      ``port_*`` absent.
    * **Home-port fallback** — ``lat``/``lon`` from the vessel's declared
      home port when no live position exists; ``ts`` is ``null``; ``port_*``
      identify the port. ``position_source`` on the vessel discriminates.

    ``lat`` and ``lon`` are required: when neither AIS nor a home port is
    available the wrapping ``last_position`` is ``null`` instead of a block
    with ``null`` coordinates. This contract lets the typed TS client treat
    the coordinates as always-present once the wrapper is non-null.
    """

    lat: float
    lon: float
    ts: str | None = None
    port_name: str | None = None
    port_country: str | None = None
    port_note: str | None = None


class VesselSummaryModel(_Permissive):
    slug: str
    name: str
    imo: str | None = None
    mmsi: str | None = None
    flag: str | None = None
    operator: str | None = None
    severity: str
    current_zones: list[str] = []
    last_position: LastPosition | None = None
    last_seen: str | None = None
    friendly: bool = False
    position_source: str | None = None


class VesselsListResponse(_Permissive):
    generated_at: str | None = None
    count: int
    vessels: list[VesselSummaryModel]


# VesselEventModel is declared here (before VesselDetailResponse) so the
# detail response can reference it without a forward declaration.
class VesselEventModel(_Permissive):
    id: int
    vessel_slug: str
    vessel_name: str | None = None
    mmsi: str | None = None
    ts: str
    event_type: str
    zone_id: str | None = None
    zone_name: str | None = None
    severity: str | None = None
    lat: float | None = None
    lon: float | None = None
    payload: dict[str, Any] | None = None


class VesselDetailResponse(_Permissive):
    summary: VesselSummaryModel
    profile: dict[str, Any] | None = None
    events: list[VesselEventModel] = []
    incidents: list[CuratedIncident] = []


# ---------- /api/positions/live -------------------------------------------


class LivePositionModel(_Permissive):
    mmsi: str
    ts: str | None = None
    lat: float | None = None
    lon: float | None = None
    sog_knots: float | None = None
    cog_deg: float | None = None
    name: str | None = None
    slug: str | None = None
    flag: str | None = None
    friendly: bool | None = None


class LivePositionsResponse(_Permissive):
    generated_at: str
    count: int
    positions: list[LivePositionModel]


# ---------- /api/events ---------------------------------------------------


class EventsResponse(_Permissive):
    count: int
    events: list[VesselEventModel]
    # Pagination block — only populated when the caller passes ?offset= or
    # the result set is truncated by the limit. Older clients ignore it.
    total: int | None = None
    limit: int | None = None
    offset: int | None = None
    has_more: bool | None = None


# ---------- /api/vessels/{slug}/sanctions ---------------------------------


class SanctionsMatch(_Permissive):
    """One OpenSanctions match for a vessel.

    Mirrors the dict shape emitted by ``get_vessel_sanctions`` after
    flattening ``OpenSanctionsClient`` results. ``schema`` keeps the
    OpenSanctions FtM schema name (e.g. ``"Vessel"`` or ``"Company"``);
    ``topics`` and ``datasets`` enumerate the catalogues that flagged
    the entity.
    """

    entity_id: str
    caption: str
    # ``schema`` is the OpenSanctions FtM entity schema (``"Vessel"`` /
    # ``"Company"``). The Python attribute is renamed to avoid shadowing
    # ``BaseModel.schema`` but the JSON key stays ``schema`` via
    # serialization alias so wire shape is unchanged.
    entity_schema: str = Field(alias="schema", serialization_alias="schema")
    score: float
    topics: list[str] = []
    datasets: list[str] = []
    matched_field: str
    matched_value: str
    source_url: str

    model_config = ConfigDict(
        extra="allow",
        populate_by_name=True,
    )


class VesselSanctionsResponse(_Permissive):
    slug: str
    queried_at: str
    imo: str | None = None
    name: str
    flag: str | None = None
    count: int
    matches: list[SanctionsMatch] = []
    provider: str
    provider_url: str
    min_score: float


# ---------- /api/vessels/{slug}/operator-background -----------------------


class OperatorBackground(_Permissive):
    """Structured Wikidata + Wikipedia metadata for a vessel operator.

    All fields are optional so the renderer can fall back gracefully
    when the operator has no Wikidata page, no Wikipedia article, or
    when individual properties are missing upstream.
    """

    query: str | None = None
    wikidata_id: str | None = None
    wikidata_url: str | None = None
    label: str | None = None
    description: str | None = None
    country: str | None = None
    headquarters: str | None = None
    founded: str | None = None
    parent_organisation: str | None = None
    industry: str | None = None
    website: str | None = None
    ticker: str | None = None
    opencorporates_id: str | None = None
    wikipedia_title: str | None = None
    wikipedia_url: str | None = None
    wikipedia_extract: str | None = None
    wikipedia_thumbnail: str | None = None


class VesselOperatorBackgroundResponse(_Permissive):
    slug: str
    operator: str | None = None
    background: OperatorBackground | None = None
    provider: str
    provider_url: str | None = None
    queried_at: str


# ---------- /api/firms/recent ---------------------------------------------


class FirmsDetectionModel(_Permissive):
    """One NASA FIRMS thermal hot-spot row, flattened from the CSV.

    Mirrors ``src.firms_client.FirmsDetection.to_dict``; ``type`` is the
    FIRMS ``detection_type`` (``3`` = offshore, the only value the
    /api/firms/recent route surfaces by default).
    """

    lat: float
    lon: float
    ts: str
    confidence: str
    bright_ti4: float | None = None
    frp: float | None = None
    daynight: str
    type: int
    satellite: str
    instrument: str


class FirmsResponse(_Permissive):
    configured: bool
    generated_at: str
    source: str
    day_range: int
    offshore_only: bool
    count: int
    detections: list[FirmsDetectionModel] = []


# ---------- /api/auto-incidents ------------------------------------------


class AutoIncidentSource(_Permissive):
    """One source citation attached to an auto-detected incident.

    Persisted as JSON in ``incidents_auto.sources_json`` so the wire
    shape is flexible — extra keys are tolerated. The renderer reads
    ``url`` and falls back to ``title`` (or the URL itself) for the
    visible label.
    """

    url: str
    title: str | None = None


class AutoIncidentModel(_Permissive):
    """Auto-detected incident row surfaced by ``/api/auto-incidents``.

    Mirrors ``_row_to_incident_auto`` field-for-field. ``details`` is
    intentionally permissive — the payload varies by event type
    (zone breach, AIS gap, transhipment) and the renderer only reads
    a small subset (``gap_hours``, ``partner_name``).
    """

    slug: str
    detected_at: str | None = None
    vessel_slug: str
    vessel_name: str
    vessel_flag: str | None = None
    event_type: str
    zone_code: str | None = None
    severity: str
    score: float | None = None
    position_lat: float | None = None
    position_lon: float | None = None
    details: dict[str, Any] | None = None
    sources: list[AutoIncidentSource] | None = None
    created_at: str | None = None
    revalidated_at: str | None = None


class AutoIncidentsListResponse(_Permissive):
    count: int
    incidents: list[AutoIncidentModel]


# ---------- /api/incidents (curated) --------------------------------------


class IncidentsListResponse(_Permissive):
    """Curated, source-cited timeline from ``config/incidents.json``."""

    metadata: CuratedIncidentMetadata
    count: int
    incidents: list[CuratedIncident]


# ---------- /api/digests --------------------------------------------------


class DigestSummary(_Permissive):
    """One weekly transhipment-review digest, listed by ``/api/digests``."""

    isoweek: str
    filename: str
    size: int
    generated_at: str


class DigestsListResponse(_Permissive):
    count: int
    digests: list[DigestSummary]


class DigestDetailResponse(_Permissive):
    """Inline-HTML body of a single weekly digest."""

    isoweek: str
    html: str
    generated_at: str
    size: int
