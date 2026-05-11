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

from pydantic import BaseModel, ConfigDict

from src.incidents import Incident as CuratedIncident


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
