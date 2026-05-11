"""FastAPI app exposing the live krill-watch dashboard.

Endpoints
---------
``GET  /api/health``                       — liveness probe.
``GET  /api/zones``                        — CCAMLR polygons (GeoJSON FC).
``GET  /api/vessels``                      — fleet roster + last status.
``GET  /api/vessels/{slug}``               — full OSINT profile.
``GET  /api/vessels/{slug}/track``         — recent AIS track points.
``GET  /api/positions/live``               — latest position per MMSI.
``GET  /api/events``                       — vessel status-change log.
``GET  /``                                 — 302 redirect to ``WEB_BASE_URL``
                                              (or ``/docs`` when unset). The
                                              Next.js cockpit at ``web/`` is
                                              the canonical UI.

The app spawns two background tasks on startup:
    * AISStream WebSocket subscriber  (live positions)
    * GFW profile refresher           (every ``GFW_REFRESH_HOURS`` hours)

Both are best-effort — if the corresponding API key is missing, the task
logs a warning and exits cleanly.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse, StreamingResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

try:  # python-dotenv is optional in production but very nice in dev.
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from src.ccamlr_scraper import CcamlrClosureFile, load_closures
from src.firms_client import FirmsClient
from src.firms_client import default_client as default_firms_client
from src.gfw_client import GFWClient
from src.gfw_client import cache_status as gfw_cache_status
from src.incidents import IncidentTimeline, load_incidents
from src.sanctions_client import OpenSanctionsClient
from src.sanctions_client import default_client as default_sanctions_client
from src.transhipment_detector import (
    TIER_CRITICAL,
    TIER_FLAGGED,
    TranshipmentDetector,
    score_fleet_window_async,
)
from src.transhipment_detector import (
    summarise as transhipment_summarise,
)
from src.vessel_db import Fleet, load_fleet
from src.wiki_client import WikiClient
from src.wiki_client import default_client as default_wiki_client

from .bus import EventBus
from .models import (
    AutoIncidentModel,
    AutoIncidentsListResponse,
    DigestDetailResponse,
    DigestsListResponse,
    EventsResponse,
    FirmsResponse,
    HealthResponse,
    IncidentsListResponse,
    LivePositionsResponse,
    StatsResponse,
    VesselDetailResponse,
    VesselOperatorBackgroundResponse,
    VesselSanctionsResponse,
    VesselsListResponse,
)
from .store import Store
from .workers import (
    run_ais_watchdog,
    run_aisstream_worker,
    run_firms_alerter,
    run_gfw_refresher,
    seed_profiles_from_disk,
)
from .zones import ZoneIndex

logger = logging.getLogger(__name__)

# ---------- Logging setup ------------------------------------------------
#
# We want two regimes:
#
# * **Dev**: human-readable colour console, easy to grep, easy to read
#   while iterating in Git Bash. The default ``logging.basicConfig`` is
#   actually fine for this — structlog renders colourful key=value pairs
#   if `colorama`/`rich` aren't strict requirements.
# * **Prod**: JSON Lines, one event per line, with timestamp, level,
#   logger name, request_id (when applicable). This is the format fly.io
#   captures, Sentry can ingest as breadcrumbs, and any external tail-like
#   pipeline (Vector, Loki, etc.) can parse without a regex.
#
# structlog wraps stdlib logging — `logging.getLogger()` calls anywhere in
# the codebase (the 87 we already have) keep working but get formatted
# through structlog's pipeline.
import structlog

_LOG_FORMAT = os.getenv("LOG_FORMAT", "json" if os.getenv("KRILL_ENV") == "production" or os.getenv("FLY_APP_NAME") else "console")
logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    # Empty format — structlog's ProcessorFormatter renders the line.
    format="%(message)s",
)
_structlog_processors: list[Any] = [
    structlog.contextvars.merge_contextvars,
    structlog.processors.add_log_level,
    structlog.processors.TimeStamper(fmt="iso", utc=True),
    structlog.processors.StackInfoRenderer(),
    structlog.processors.format_exc_info,
    # Final renderer chosen by env.
    (
        structlog.processors.JSONRenderer()
        if _LOG_FORMAT == "json"
        else structlog.dev.ConsoleRenderer(colors=False)
    ),
]
structlog.configure(
    processors=_structlog_processors,
    wrapper_class=structlog.make_filtering_bound_logger(
        logging.getLevelName(os.getenv("LOG_LEVEL", "INFO"))
    ),
    context_class=dict,
    logger_factory=structlog.PrintLoggerFactory(),
    cache_logger_on_first_use=True,
)

# ---------- Error tracking (Sentry) -------------------------------------
#
# Initialised eagerly at import time, before FastAPI builds its app, so
# even startup-time exceptions get captured. DSN comes from env; when
# absent we no-op silently — local dev should not require a Sentry
# account to run the API. When set, we capture exceptions at full rate
# and send a tiny fraction (10%) of traces; that's a reasonable
# observability spend on a fly.io shared-cpu machine.
_sentry_dsn = os.getenv("SENTRY_DSN", "").strip()
if _sentry_dsn:
    import sentry_sdk
    from sentry_sdk.integrations.asyncio import AsyncioIntegration
    from sentry_sdk.integrations.fastapi import FastApiIntegration
    from sentry_sdk.integrations.starlette import StarletteIntegration

    sentry_sdk.init(
        dsn=_sentry_dsn,
        environment=os.getenv("SENTRY_ENVIRONMENT", "production"),
        release=os.getenv("KRILL_WATCH_GIT_SHA", "0.2.0"),
        traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0.1")),
        # Don't include the request body — contributions can carry PII the
        # privacy policy promised never reaches a third-party processor.
        send_default_pii=False,
        max_breadcrumbs=50,
        integrations=[
            FastApiIntegration(transaction_style="endpoint"),
            StarletteIntegration(transaction_style="endpoint"),
            AsyncioIntegration(),
        ],
    )
    logger.info("sentry: configured (env=%s)", os.getenv("SENTRY_ENVIRONMENT", "production"))
else:
    logger.info("sentry: disabled (no SENTRY_DSN)")

ROOT = Path(__file__).resolve().parent.parent
ZONES_PATH = ROOT / "config" / "ccamlr_areas.geojson"
FLEET_PATH = ROOT / "config" / "krill_fleet.json"
INCIDENTS_PATH = ROOT / "config" / "incidents.json"
CLOSURES_PATH = ROOT / "config" / "ccamlr_closures.json"


def _read_backup_status(db_path: Path) -> dict[str, Any] | None:
    """Read the backup status sentinel written by ``scripts/backup_duckdb.py``.

    Returns ``None`` when no backup ever ran (sentinel absent) or the file
    is corrupt. Adds a derived ``age_seconds`` so the frontend can render
    "backup ran X hours ago" without re-parsing the timestamp.
    """
    sentinel = db_path.parent / ".backup_status.json"
    if not sentinel.exists():
        return None
    try:
        with sentinel.open("r", encoding="utf-8") as fh:
            payload = json.load(fh)
    except (OSError, json.JSONDecodeError):
        return None
    last_str = payload.get("last_backup_at")
    if isinstance(last_str, str):
        try:
            last = datetime.fromisoformat(last_str)
            payload["age_seconds"] = (datetime.now(UTC) - last).total_seconds()
        except ValueError:
            payload["age_seconds"] = None
    return payload


def _slug(name: str) -> str:
    return name.lower().replace(" ", "_")


def _vessel_summary(vessel, status: dict[str, Any] | None) -> dict[str, Any]:
    """Merge static identity with the live status row from the store.

    When no live AIS position is available but the vessel declares a
    ``home_port`` in the static config, we surface that port as a fallback
    ``last_position`` and tag the row with ``position_source="home_port"``.
    The frontend renders home-port markers in a distinct (grey) style so
    journalists never confuse them with a live ping.
    """
    last_pos: dict[str, Any] | None = None
    position_source: str | None = None
    if status and status.get("last_lat") is not None:
        last_pos = {
            "lat": status["last_lat"],
            "lon": status["last_lon"],
            "ts": status.get("last_ts"),
        }
        position_source = "ais"
    elif vessel.home_port is not None:
        last_pos = {
            "lat": vessel.home_port.lat,
            "lon": vessel.home_port.lon,
            "ts": None,
            "port_name": vessel.home_port.name,
            "port_country": vessel.home_port.country,
            "port_note": vessel.home_port.note,
        }
        position_source = "home_port"
    return {
        "slug": _slug(vessel.name),
        "name": vessel.name,
        "imo": vessel.imo,
        "mmsi": vessel.mmsi,
        "flag": vessel.flag,
        "operator": vessel.operator,
        "registered_owner": vessel.registered_owner,
        "ownership_pending": vessel.ownership_pending,
        "vessel_type": vessel.vessel_type,
        "mission": vessel.mission,
        "friendly": bool(vessel.friendly),
        "severity": (status or {}).get("severity") or ("CPWF" if vessel.friendly else "UNKNOWN"),
        "current_zones": (status or {}).get("current_zones") or [],
        "last_position": last_pos,
        "last_seen": (status or {}).get("last_ts"),
        "updated_at": (status or {}).get("updated_at"),
        "position_source": position_source,
    }


def _validate_environment() -> None:
    """Surface missing or misconfigured env vars at startup.

    The goal is to *fail loudly* in production for the few values that
    silently disable a feature when absent. We split into two tiers:

    * **Required** — refuses to start when missing. The server can run in
      a usable state without these (we don't list any, currently), but
      the deployment is broken in a way the operator likely didn't intend.
    * **Recommended** — logs a WARNING. Skipping these degrades a feature
      (e.g. no AISSTREAM_API_KEY → live AIS feed silent), but the API and
      static dashboard still work.

    In production (``KRILL_ENV=production`` or fly.io's ``FLY_APP_NAME``
    set), missing recommended values escalate to ERRORs. They never abort
    startup though — fly.io would treat a hard exit as a deploy failure
    and roll back.
    """
    required: list[tuple[str, str]] = []
    recommended: list[tuple[str, str]] = [
        ("AISSTREAM_API_KEY", "live AIS feed will be silent (no real-time positions)"),
        ("GFW_API_KEY", "Global Fishing Watch profiles will be cache-only"),
        ("FIRMS_MAP_KEY", "NASA FIRMS hot-spot layer will always return []"),
        ("KRILL_REVALIDATE_SECRET", "incident webhooks won't refresh /incident/<slug> ISR pages"),
        ("KRILL_INTERNAL_SECRET", "internal /api/internal/* endpoints will be unreachable"),
        ("SENTRY_DSN", "errors won't be captured to Sentry (stdout only)"),
    ]
    in_prod = bool(
        os.getenv("KRILL_ENV") == "production"
        or os.getenv("FLY_APP_NAME")
    )

    missing_required = [(k, why) for (k, why) in required if not os.getenv(k)]
    missing_recommended = [(k, why) for (k, why) in recommended if not os.getenv(k)]

    if missing_required:
        for k, why in missing_required:
            logger.error("env: %s missing — %s", k, why)
        raise RuntimeError(
            f"Refusing to start: required env vars missing: "
            f"{', '.join(k for k, _ in missing_required)}"
        )

    if missing_recommended:
        level = logger.error if in_prod else logger.warning
        for k, why in missing_recommended:
            level("env: %s missing — %s", k, why)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Spin up background workers; tear down on shutdown."""
    _validate_environment()
    fleet: Fleet = load_fleet(FLEET_PATH)
    db_path = os.getenv("KRILL_DB_PATH")
    store = Store(db_path) if db_path else Store()
    zones = ZoneIndex(ZONES_PATH)
    bus = EventBus()
    incidents: IncidentTimeline = load_incidents(INCIDENTS_PATH)
    closures: CcamlrClosureFile = load_closures(CLOSURES_PATH)

    app.state.fleet = fleet
    app.state.store = store
    app.state.zones = zones
    app.state.bus = bus
    app.state.incidents = incidents
    app.state.closures = closures
    # Process-wide OpenSanctions client (free + open API, no key required;
    # cache lives in data/cache/sanctions/, TTL 24 h). Constructed once so
    # the cache is shared across requests.
    app.state.sanctions_client = default_sanctions_client()
    # Wikidata + Wikipedia REST client for operator background lookups.
    # Cache lives in data/cache/wiki/, TTL 7 days because operator
    # metadata changes on a quarterly cadence at most.
    app.state.wiki_client = default_wiki_client()
    # NASA FIRMS thermal anomaly client. Cache lives in data/cache/firms/,
    # TTL 30 min — well below the satellite revisit cadence so a fresh
    # pass shows up quickly without hammering the upstream API.
    app.state.firms_client = default_firms_client()

    seeded = seed_profiles_from_disk(fleet=fleet, store=store)
    if seeded:
        logger.info("startup: seeded %d profiles from disk", seeded)

    tasks: list[asyncio.Task[Any]] = []

    if os.getenv("DISABLE_WORKERS") != "1":
        tasks.append(asyncio.create_task(
            run_aisstream_worker(fleet=fleet, store=store, zones=zones, bus=bus),
            name="aisstream-worker",
        ))
        tasks.append(asyncio.create_task(
            run_gfw_refresher(fleet=fleet, store=store),
            name="gfw-refresher",
        ))
        tasks.append(asyncio.create_task(
            run_ais_watchdog(store=store),
            name="ais-watchdog",
        ))
        tasks.append(asyncio.create_task(
            run_firms_alerter(store=store),
            name="firms-alerter",
        ))
    else:
        logger.info("DISABLE_WORKERS=1 — running API only")

    try:
        yield
    finally:
        for t in tasks:
            t.cancel()
        for t in tasks:
            try:
                await t
            except (asyncio.CancelledError, Exception):
                pass
        store.close()


app = FastAPI(
    title="krill-watch",
    description="Maritime OSINT dashboard for the Antarctic krill fleet.",
    version="0.2.0",
    lifespan=lifespan,
)

# ---------- Rate limiting -------------------------------------------------
#
# Public endpoints are unauthenticated and call out to upstreams that have
# their own quotas (NASA FIRMS = 5k/10min, Wikidata, OpenSanctions). Without
# a per-IP cap a Reddit hug-of-death would (a) burn the FIRMS quota for
# everyone, (b) hammer the OSINT box, (c) blow up fly.io egress. Limits are
# applied per-route below via the ``@limiter.limit`` decorator. Defaults
# are deliberately generous for read endpoints, tight for the contribute
# POST (spam vector). Raise via ``KRILL_RATE_LIMIT_*`` envs in prod if a
# legitimate partner needs a bigger budget.
#
# Storage: in-memory by default (single fly machine). When we scale to
# multiple machines, switch to Redis via ``RATELIMIT_STORAGE_URI``.
limiter = Limiter(
    key_func=get_remote_address,
    default_limits=[],  # no global default — explicit per-route
    storage_uri=os.getenv("RATELIMIT_STORAGE_URI", "memory://"),
    headers_enabled=True,
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


# ---------- Request ID + structlog binding ------------------------------
#
# Every request gets a short random ID injected into structlog's
# context-locals. Subsequent ``logger.info(..., request_id=...)`` calls
# inherit it automatically — operators can then correlate a Sentry event
# back to the exact log lines that preceded it.
#
# We honour ``X-Request-ID`` from upstream proxies (fly.io edge) so a
# request flowing through multiple services keeps the same ID.
import secrets as _secrets


@app.middleware("http")
async def _bind_request_context(request: Request, call_next):
    rid = request.headers.get("x-request-id") or _secrets.token_hex(8)
    structlog.contextvars.bind_contextvars(
        request_id=rid,
        method=request.method,
        path=request.url.path,
    )
    try:
        response = await call_next(request)
        response.headers["X-Request-ID"] = rid
        return response
    finally:
        structlog.contextvars.clear_contextvars()


# ---------- CORS ----------------------------------------------------------
#
# Allowed origins come from ``KRILL_CORS_ORIGINS`` (comma-separated). In
# production this MUST be set to the canonical site URL(s). The fallback
# wildcard is only used in dev / when the env is absent — fine for an
# unauthenticated read API but we want the production fly.io machine to
# refuse calls from anywhere other than krill-free.org.
_cors_raw = os.getenv("KRILL_CORS_ORIGINS", "").strip()
if _cors_raw:
    _cors_origins = [o.strip() for o in _cors_raw.split(",") if o.strip()]
else:
    _cors_origins = ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# ---------- API routes ---------------------------------------------------


@app.get("/api/health", response_model=HealthResponse)
async def health() -> dict[str, Any]:
    """Liveness + data-freshness probe.

    Surfaces the *real* state of upstream evidence so the frontend can render
    cause-aware empty states ("waiting for first GFW poll", "running on stale
    cache, no key configured") instead of a silent zero.
    """
    store: Store = app.state.store
    gen_at, _profiles = store.load_profiles()

    interval_h = float(os.getenv("GFW_REFRESH_HOURS", "6"))
    next_refresh_at = (
        gen_at + timedelta(hours=interval_h) if gen_at else None
    )

    return {
        "status": "ok",
        "ts": datetime.now(UTC).isoformat(),
        "version": app.version,
        "schema_version": store.schema_version(),
        "ais_stream": {
            "configured": bool(os.getenv("AISSTREAM_API_KEY")),
        },
        "gfw": {
            "snapshot_at": gen_at.isoformat() if gen_at else None,
            "next_refresh_at": (
                next_refresh_at.isoformat() if next_refresh_at else None
            ),
            "cache": gfw_cache_status(),
        },
        "backup": _read_backup_status(store.db_path),
        "workers_disabled": os.getenv("DISABLE_WORKERS") == "1",
    }


MARITIME_ZONES_DIR = ROOT / "config" / "maritime_zones"


@app.get("/api/zones")
async def get_zones() -> JSONResponse:
    """All zone polygons as a single GeoJSON FeatureCollection.

    Combines the CCAMLR polygons (``config/ccamlr_areas.geojson``) with the
    Marine Regions / WDPA / IWC additions in ``config/maritime_zones/``.
    The frontend uses this endpoint to render every campaign's relevant
    boundaries on the live tracker map (Antarctic for krill, EEZ for
    West Africa, GMR for Galápagos, sanctuary for whaling).
    """
    features: list[dict[str, Any]] = []
    sources: list[dict[str, Any]] = []
    with ZONES_PATH.open("r", encoding="utf-8") as fh:
        ccamlr = json.load(fh)
    features.extend(ccamlr.get("features") or [])
    sources.append({"file": "ccamlr_areas.geojson", "license": "CC-BY 4.0"})
    if MARITIME_ZONES_DIR.exists():
        for path in sorted(MARITIME_ZONES_DIR.glob("*.geojson")):
            try:
                with path.open("r", encoding="utf-8") as fh:
                    fc = json.load(fh)
            except (OSError, json.JSONDecodeError) as exc:
                logger.warning("zones merge: %s skipped — %s", path, exc)
                continue
            features.extend(fc.get("features") or [])
            meta = fc.get("metadata") or {}
            sources.append(
                {
                    "file": path.name,
                    "source": meta.get("source"),
                    "license": meta.get("license"),
                    "fetched_at": meta.get("fetched_at"),
                }
            )
    return JSONResponse(
        {
            "type": "FeatureCollection",
            "metadata": {
                "sources": sources,
                "feature_count": len(features),
            },
            "features": features,
        }
    )


@app.get("/api/vessels", response_model=VesselsListResponse)
async def list_vessels() -> dict[str, Any]:
    """Roster + latest status for every vessel."""
    fleet: Fleet = app.state.fleet
    store: Store = app.state.store
    statuses = {s["vessel_slug"]: s for s in store.all_status()}
    vessels = [
        _vessel_summary(v, statuses.get(_slug(v.name)))
        for v in fleet.vessels
    ]
    gen_at, _ = store.load_profiles()
    return {
        "generated_at": gen_at.isoformat() if gen_at else None,
        "count": len(vessels),
        "vessels": vessels,
    }


@app.get("/api/vessels/{slug}", response_model=VesselDetailResponse)
async def get_vessel(slug: str) -> dict[str, Any]:
    fleet: Fleet = app.state.fleet
    store: Store = app.state.store

    vessel = next((v for v in fleet.vessels if _slug(v.name) == slug), None)
    if not vessel:
        raise HTTPException(404, f"Unknown vessel slug: {slug}")

    status = store.get_status(slug)
    summary = _vessel_summary(vessel, status)

    _, profiles = store.load_profiles()
    profile = next((p for p in profiles if _slug(p.get("identity", {}).get("name", "")) == slug), None)

    incidents: IncidentTimeline = app.state.incidents
    return {
        "summary": summary,
        "profile": profile,
        "events": store.recent_events(vessel_slug=slug, limit=200),
        "incidents": [i.model_dump() for i in incidents.for_slug(slug)],
    }


def _resolve_track_window(
    hours: int | None,
    since_iso: str | None,
    until_iso: str | None,
) -> tuple[datetime, datetime]:
    """Coalesce ``hours`` and explicit ISO range into a (since, until) pair.

    Range inputs take precedence over ``hours``. ``until`` defaults to now.
    Caps the total window at 90 days to bound DuckDB scan and JSON payload.
    """
    now = datetime.now(UTC)
    if since_iso:
        try:
            since = datetime.fromisoformat(since_iso.replace("Z", "+00:00"))
            if since.tzinfo is None:
                since = since.replace(tzinfo=UTC)
        except ValueError as exc:
            raise HTTPException(422, f"invalid 'since': {exc}") from exc
        if until_iso:
            try:
                until = datetime.fromisoformat(until_iso.replace("Z", "+00:00"))
                if until.tzinfo is None:
                    until = until.replace(tzinfo=UTC)
            except ValueError as exc:
                raise HTTPException(422, f"invalid 'until': {exc}") from exc
        else:
            until = now
        if since >= until:
            raise HTTPException(422, "'since' must be earlier than 'until'")
        if (until - since).days > 90:
            raise HTTPException(422, "window exceeds 90-day cap")
        return since, until
    # Fallback: hours-based window (24h default if neither provided).
    h = hours if hours is not None else 24
    return now - timedelta(hours=h), now


@app.get("/api/vessels/{slug}/sanctions", response_model=VesselSanctionsResponse)
@limiter.limit(os.getenv("KRILL_RATE_LIMIT_SANCTIONS", "60/5minutes"))
async def get_vessel_sanctions(
    request: Request, response: Response, slug: str
) -> dict[str, Any]:
    """OpenSanctions matches for one vessel — IMO + name + flag query.

    Backed by ``src.sanctions_client.OpenSanctionsClient`` which caches each
    response on disk for 24 h, so this endpoint is cheap to call from the
    UI and does not hammer the upstream public API. When the network is
    unreachable the client returns an empty list and we still respond 200
    with ``count=0`` — the caller never breaks because of OpenSanctions.
    """
    fleet: Fleet = app.state.fleet
    vessel = next((v for v in fleet.vessels if _slug(v.name) == slug), None)
    if not vessel:
        raise HTTPException(404, f"Unknown vessel slug: {slug}")
    client: OpenSanctionsClient = getattr(
        app.state, "sanctions_client", None
    ) or default_sanctions_client()
    matches = await client.match_vessel_async(
        imo=vessel.imo,
        name=vessel.name,
        flag=vessel.flag,
    )
    return {
        "slug": slug,
        "queried_at": datetime.now(UTC).isoformat(),
        "imo": vessel.imo,
        "name": vessel.name,
        "flag": vessel.flag,
        "count": len(matches),
        "matches": [
            {
                "entity_id": m.entity_id,
                "caption": m.caption,
                "schema": m.schema,
                "score": round(m.score, 3),
                "topics": list(m.topics),
                "datasets": list(m.datasets),
                "matched_field": m.matched_field,
                "matched_value": m.matched_value,
                "source_url": m.source_url,
            }
            for m in matches
        ],
        "provider": "OpenSanctions",
        "provider_url": "https://www.opensanctions.org/",
        "min_score": client.min_score,
    }


@app.get(
    "/api/vessels/{slug}/operator-background",
    response_model=VesselOperatorBackgroundResponse,
)
@limiter.limit(os.getenv("KRILL_RATE_LIMIT_OPERATOR_BG", "60/5minutes"))
async def get_vessel_operator_background(
    request: Request, response: Response, slug: str
) -> dict[str, Any]:
    """Operator background sourced from Wikidata + Wikipedia REST.

    Returns a uniform payload (always 200) with structured metadata
    (country, headquarters, founded, parent_organisation, ticker,
    website) plus a Wikipedia summary + thumbnail when an English article
    exists. Backed by ``src.wiki_client.WikiClient`` which caches each
    operator on disk for 7 days. Empty payload when the operator has no
    Wikidata page or the upstream is unreachable.
    """
    fleet: Fleet = app.state.fleet
    vessel = next((v for v in fleet.vessels if _slug(v.name) == slug), None)
    if not vessel:
        raise HTTPException(404, f"Unknown vessel slug: {slug}")
    operator = (vessel.operator or "").strip()
    if not operator:
        return {
            "slug": slug,
            "operator": None,
            "background": None,
            "provider": "Wikidata + Wikipedia",
            "queried_at": datetime.now(UTC).isoformat(),
        }
    client: WikiClient = getattr(
        app.state, "wiki_client", None
    ) or default_wiki_client()
    bg = await client.resolve_async(operator)
    return {
        "slug": slug,
        "operator": operator,
        "background": bg.to_dict() if bg else None,
        "provider": "Wikidata + Wikipedia",
        "provider_url": "https://www.wikidata.org/",
        "queried_at": datetime.now(UTC).isoformat(),
    }


@app.get("/api/vessels/{slug}/track")
async def get_track(
    slug: str,
    hours: int | None = Query(None, ge=1, le=2160, description="window length in hours (legacy)"),
    since: str | None = Query(None, description="ISO 8601 datetime — start of window"),
    until: str | None = Query(None, description="ISO 8601 datetime — end of window (default now)"),
    max_points: int = Query(5000, ge=100, le=50000, description="decimation cap"),
) -> dict[str, Any]:
    """AIS track for one vessel.

    Backward-compatible: ``?hours=24`` keeps working. New range mode accepts
    ``?since=ISO&until=ISO`` (ISO 8601) up to a 90-day cap. When the result
    exceeds ``max_points``, uniform-stride decimation is applied and
    ``decimated: true`` is returned alongside ``raw_count``.
    """
    from .decimation import decimate

    fleet: Fleet = app.state.fleet
    store: Store = app.state.store
    vessel = next((v for v in fleet.vessels if _slug(v.name) == slug), None)
    if not vessel:
        raise HTTPException(404, f"Unknown vessel slug: {slug}")
    since_dt, until_dt = _resolve_track_window(hours, since, until)
    if not vessel.mmsi:
        return {
            "slug": slug,
            "since": since_dt.isoformat(),
            "until": until_dt.isoformat(),
            "points": [],
            "decimated": False,
            "raw_count": 0,
        }
    raw_points = store.track_range(vessel.mmsi, since_dt, until_dt)
    points, decimated = decimate(raw_points, max_points=max_points)
    return {
        "slug": slug,
        "since": since_dt.isoformat(),
        "until": until_dt.isoformat(),
        "points": points,
        "decimated": decimated,
        "raw_count": len(raw_points),
    }


@app.get("/api/vessels/{slug}/positions")
async def get_vessel_positions(
    slug: str,
    days: int = Query(30, ge=1, le=90, description="lookback window in days"),
    downsample: int = Query(
        15, ge=1, le=60, description="downsample bucket in minutes when > 1000 points"
    ),
) -> JSONResponse:
    """Historical positions + scrubber events for the timeline UI (P2-T03/T04).

    Returns a downsampled track over the past ``days`` along with key events
    (zone enter/leave, AIS gap open/close, severity changes) for the same
    window. Cached one minute since the worker writes new rows on a much
    longer cadence than the human eye distinguishes on a 30-day trail.
    """
    from .services.positions_history import get_positions_history

    store: Store = app.state.store
    zones: ZoneIndex = app.state.zones
    history = get_positions_history(
        store=store,
        zones=zones,
        slug=slug,
        days=days,
        downsample_minutes=downsample,
    )
    if history is None:
        raise HTTPException(404, f"Unknown vessel slug: {slug}")
    return JSONResponse(
        content=history.to_dict(),
        headers={"Cache-Control": "public, max-age=60"},
    )


@app.get("/api/vessels/{slug}/timeline")
async def get_vessel_timeline(
    slug: str,
    hours: int | None = Query(None, ge=1, le=2160),
    since: str | None = Query(None),
    until: str | None = Query(None),
    max_points: int = Query(5000, ge=100, le=50000),
) -> dict[str, Any]:
    """Aggregated payload for the vessel-detail map: positions + events.

    Returns one JSON envelope so the frontend issues a single request when
    rendering a vessel's track + event markers in the same window.
    """
    from .decimation import decimate

    fleet: Fleet = app.state.fleet
    store: Store = app.state.store
    vessel = next((v for v in fleet.vessels if _slug(v.name) == slug), None)
    if not vessel:
        raise HTTPException(404, f"Unknown vessel slug: {slug}")
    since_dt, until_dt = _resolve_track_window(hours, since, until)

    raw_points = store.track_range(vessel.mmsi, since_dt, until_dt) if vessel.mmsi else []
    points, decimated = decimate(raw_points, max_points=max_points)

    # The store keeps events on the slug (vessel_slug column). recent_events
    # sorts DESC; we filter to the requested window after the fact rather
    # than threading another store helper. Window <= 90d so payload is small.
    all_events = store.recent_events(vessel_slug=slug, limit=2000)
    events_in_window: list[dict[str, Any]] = []
    for ev in all_events:
        ts = ev.get("ts")
        try:
            ts_dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00")) if ts else None
        except ValueError:
            ts_dt = None
        if ts_dt and ts_dt.tzinfo is None:
            ts_dt = ts_dt.replace(tzinfo=UTC)
        if ts_dt and since_dt <= ts_dt <= until_dt:
            events_in_window.append(ev)
    events_in_window.sort(key=lambda e: str(e.get("ts") or ""))

    return {
        "slug": slug,
        "vessel_name": vessel.name,
        "mmsi": vessel.mmsi,
        "imo": vessel.imo,
        "flag": vessel.flag,
        "since": since_dt.isoformat(),
        "until": until_dt.isoformat(),
        "positions": points,
        "events": events_in_window,
        "decimated": decimated,
        "raw_count": len(raw_points),
        "generated_at": datetime.now(UTC).isoformat(),
    }


@app.get("/api/positions/live", response_model=LivePositionsResponse)
async def live_positions(hours: int = Query(24, ge=1, le=168)) -> dict[str, Any]:
    """Last position per MMSI within the requested window."""
    store: Store = app.state.store
    fleet: Fleet = app.state.fleet
    by_mmsi = {v.mmsi: v for v in fleet.vessels if v.mmsi}
    since = datetime.now(UTC) - timedelta(hours=hours)

    positions = store.latest_positions(since=since)
    enriched = []
    for p in positions:
        v = by_mmsi.get(p["mmsi"])
        if v:
            p["name"] = v.name
            p["slug"] = _slug(v.name)
            p["flag"] = v.flag
            p["friendly"] = bool(v.friendly)
        enriched.append(p)
    return {
        "generated_at": datetime.now(UTC).isoformat(),
        "count": len(enriched),
        "positions": enriched,
    }


@app.get("/api/positions/in-zone")
async def positions_in_zone(
    zone: str = Query("convention_area", description="Zone id to filter by (e.g. convention_area, 48.1)"),
    hours: int = Query(24, ge=1, le=168),
    exclude_fleet: bool = Query(False, description="Exclude fleet MMSIs from results"),
) -> dict[str, Any]:
    """Latest AIS position per MMSI within a named CCAMLR zone polygon.

    Uses the ZoneIndex to filter geographically. When exclude_fleet=true,
    fleet MMSIs (from the authorised-vessels list) are removed, leaving only
    ambient non-fleet traffic.
    """
    store: Store = app.state.store
    zones: ZoneIndex = app.state.zones
    fleet: Fleet = app.state.fleet

    fleet_mmsis: set[str] = {v.mmsi for v in fleet.vessels if v.mmsi}
    since = datetime.now(UTC) - timedelta(hours=hours)

    zone_id_map = {
        "convention_area": "CCAMLR-AREA",
        "ccamlr_area": "CCAMLR-AREA",
        "48.1": "48.1", "48.2": "48.2", "48.3": "48.3", "48.4": "48.4",
        "mpa_soiss": "MPA-SOISS",
    }
    target_zone_id = zone_id_map.get(zone.lower(), zone)
    target_zone = next((z for z in zones.zones if z.id == target_zone_id), None)

    all_positions = store.latest_positions(since=since)

    results = []
    for p in all_positions:
        mmsi = p["mmsi"]
        if exclude_fleet and mmsi in fleet_mmsis:
            continue
        lat, lon = p.get("lat"), p.get("lon")
        if lat is None or lon is None:
            continue
        if target_zone is not None:
            from shapely.geometry import Point
            pt = Point(lon, lat)
            if not target_zone.geometry.contains(pt):
                continue
        results.append(p)

    return {
        "generated_at": datetime.now(UTC).isoformat(),
        "zone": zone,
        "hours": hours,
        "exclude_fleet": exclude_fleet,
        "count": len(results),
        "positions": results,
    }


@app.get("/api/firms/recent", response_model=FirmsResponse)
@limiter.limit(os.getenv("KRILL_RATE_LIMIT_FIRMS", "30/5minutes"))
async def firms_recent(
    request: Request,
    response: Response,
    days: int = Query(5, ge=1, le=5, description="Rolling window length, days (1..5)"),
    offshore_only: bool = Query(
        True,
        description="Filter to FIRMS detection_type=3 (offshore — candidate fishing vessels)",
    ),
    bbox: str | None = Query(
        None,
        description="Override bbox 'west,south,east,north' (default keeps the CCAMLR-48 zone south of -54°S)",
    ),
) -> dict[str, Any]:
    """NASA FIRMS thermal hot-spots in the krill operating area.

    Surfaces VIIRS-NRT detections that are *not* visible in the AIS feed —
    e.g. fishing vessels operating with their work-deck lights at night
    inside CCAMLR-48 while broadcasting no AIS. The frontend renders them
    as pulsing dots colour-graded by age (newer = brighter).

    Returns a stable shape even when ``FIRMS_MAP_KEY`` is unset or the
    upstream is down: ``{ "configured": false, "count": 0, "detections": [] }``.
    The frontend treats every degraded mode the same.
    """
    client: FirmsClient = app.state.firms_client
    detections = await client.fetch_async(
        bbox=bbox or os.getenv("FIRMS_BBOX", "-70,-78,-20,-54"),
        day_range=int(days),
        offshore_only=bool(offshore_only),
    )
    return {
        "configured": client.configured,
        "generated_at": datetime.now(UTC).isoformat(),
        "source": os.getenv("FIRMS_SOURCE", "VIIRS_NOAA20_NRT"),
        "day_range": int(days),
        "offshore_only": bool(offshore_only),
        "count": len(detections),
        "detections": [d.to_dict() for d in detections],
    }


@app.post("/api/_dev/test-alert")
async def dev_test_alert(
    vessel: str = Query(..., description="Vessel slug (e.g. antarctic_endurance)"),
    zone: str = Query("MPA-SOISS", description="Zone id to attribute the synthetic event to"),
    severity: str = Query("CRITICAL", description="Severity tier (only CRITICAL fires)"),
    event_type: str = Query("ZONE_ENTERED", description="ZONE_ENTERED or SEVERITY_CHANGED"),
) -> dict[str, Any]:
    """Fire a synthetic event through the live notifier — dev-only.

    Disabled outside ``DISABLE_WORKERS=1`` mode unless ``KRILL_ALLOW_DEV_ENDPOINTS=1``
    is also set. Lets you verify webhook delivery + embed rendering without
    waiting for a real AIS event.
    """
    if os.getenv("DISABLE_WORKERS") != "1" and os.getenv("KRILL_ALLOW_DEV_ENDPOINTS") != "1":
        raise HTTPException(403, "dev endpoints disabled in production mode")

    fleet: Fleet = app.state.fleet
    zones: ZoneIndex = app.state.zones
    v = next((vessel_ for vessel_ in fleet.vessels if _slug(vessel_.name) == vessel), None)
    if v is None:
        raise HTTPException(404, f"unknown vessel slug: {vessel}")
    z = next((zone_ for zone_ in zones.zones if zone_.id == zone), None)

    from src.notifier import send_live_alert

    payload: dict[str, Any] = {
        "vessel_slug": vessel,
        "vessel_name": v.name,
        "mission": v.mission,
        "ts": datetime.now(UTC).isoformat(),
        "event_type": event_type,
        "zone_id": zone,
        "zone_name": z.name if z else zone,
        "severity": severity,
        "lat": -62.5,
        "lon": -45.0,
    }
    if event_type == "SEVERITY_CHANGED":
        payload["payload"] = {"from": "WATCH", "to": severity}

    dispatched = await send_live_alert(payload)
    return {
        "dispatched": dispatched,
        "event": payload,
        "note": (
            "If dispatched=false: check DISCORD_WEBHOOK_URL or SLACK_WEBHOOK_URL is set, "
            "or that you are not on cooldown (10-min window per vessel/zone/kind)."
        ),
    }


@app.get("/api/events", response_model=EventsResponse)
async def events(
    vessel: str | None = None,
    type: str | None = None,
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
) -> dict[str, Any]:
    """Vessel event log with optional filters and offset-based pagination.

    The legacy shape (``{count, events}``) is preserved for old clients;
    when ``offset`` is supplied or the result is truncated by ``limit``,
    we additionally surface ``total``, ``limit``, ``offset``, ``has_more``
    so a paginating UI can advance through the log without race conditions.
    """
    store: Store = app.state.store
    total = store.count_events(vessel_slug=vessel, event_type=type)
    rows = store.recent_events(
        vessel_slug=vessel,
        event_type=type,
        limit=limit,
        offset=offset,
    )
    has_more = offset + len(rows) < total
    return {
        "count": len(rows),
        "events": rows,
        "total": total,
        "limit": limit,
        "offset": offset,
        "has_more": has_more,
    }


@app.get("/api/incidents", response_model=IncidentsListResponse)
async def list_incidents(
    vessel: str | None = Query(None, description="Filter to a specific vessel slug"),
    confidence: str | None = Query(None, description="HIGH/MEDIUM/LOW"),
) -> dict[str, Any]:
    """Curated, source-cited incident timeline.

    Includes fleet-wide entries (vessel_slug=None) regardless of vessel filter,
    because they describe the operational context every vessel sits inside.
    """
    incidents: IncidentTimeline = app.state.incidents
    items = incidents.for_slug(vessel) if vessel else list(incidents.incidents)
    if confidence:
        items = [i for i in items if i.confidence == confidence.upper()]
    items = sorted(items, key=lambda i: i.date, reverse=True)
    return {
        "metadata": incidents.metadata.model_dump(),
        "count": len(items),
        "incidents": [i.model_dump() for i in items],
    }


# ---------- Auto-detected incidents (P3-T01) -----------------------------
# /api/incidents (above) serves the curated file-backed timeline. The
# routes below back the auto-generated /incident/<slug> pages: they
# accept POSTs from the in-process pipeline (via X-Internal header) and
# expose read endpoints for the front-end ISR layer. Namespaced under
# /api/auto-incidents to avoid colliding with the curated route.


@app.post("/api/internal/incident", include_in_schema=False)
async def create_auto_incident(
    payload: dict[str, Any],
    request: Request,
) -> JSONResponse:
    """Internal endpoint — pipeline emits an incident here.

    Auth: shared secret in the X-Internal header, matching env var
    KRILL_INTERNAL_SECRET. We deliberately do not document this in the
    OpenAPI schema.
    """
    expected = os.getenv("KRILL_INTERNAL_SECRET", "")
    given = request.headers.get("X-Internal", "")
    if not expected or given != expected:
        raise HTTPException(401, "unauthorized")

    from .services.incident_emitter import IncidentPayload, emit_incident

    try:
        detected_at_raw = payload.get("detected_at")
        if isinstance(detected_at_raw, str):
            detected_at = datetime.fromisoformat(detected_at_raw.replace("Z", "+00:00"))
        elif isinstance(detected_at_raw, datetime):
            detected_at = detected_at_raw
        else:
            raise ValueError("detected_at required")
        ip = IncidentPayload(
            vessel_slug=str(payload["vessel_slug"]),
            vessel_name=str(payload["vessel_name"]),
            vessel_flag=payload.get("vessel_flag"),
            event_type=str(payload["event_type"]),
            zone_code=payload.get("zone_code"),
            severity=str(payload["severity"]),
            detected_at=detected_at,
            score=payload.get("score"),
            position_lat=payload.get("position_lat"),
            position_lon=payload.get("position_lon"),
            details=payload.get("details"),
            sources=payload.get("sources"),
        )
    except (KeyError, ValueError, TypeError) as exc:
        raise HTTPException(422, f"invalid payload: {exc}") from exc

    store: Store = app.state.store
    slug = await emit_incident(store, ip)
    persisted = store.get_incident_auto(slug)
    return JSONResponse(content={"incident": persisted}, status_code=201)


@app.get("/api/auto-incidents", response_model=AutoIncidentsListResponse)
async def list_auto_incidents(
    vessel: str | None = Query(None, description="Filter to one vessel slug"),
    since: str | None = Query(None, description="ISO datetime — earliest detected_at"),
    limit: int = Query(50, ge=1, le=500),
) -> dict[str, Any]:
    """Public list of auto-detected incidents — backs /incidents page."""
    store: Store = app.state.store
    since_dt: datetime | None = None
    if since:
        try:
            since_dt = datetime.fromisoformat(since.replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(422, f"invalid 'since': {exc}") from exc
    items = store.list_incidents_auto(vessel=vessel, since=since_dt, limit=limit)
    return {"count": len(items), "incidents": items}


@app.get("/api/auto-incidents/{slug}", response_model=AutoIncidentModel)
async def get_auto_incident(slug: str) -> dict[str, Any]:
    """Single auto-detected incident — fed to /incident/<slug> ISR pages."""
    store: Store = app.state.store
    item = store.get_incident_auto(slug)
    if not item:
        raise HTTPException(404, f"unknown incident slug: {slug}")
    return item


# ---------- Weekly digests (P3-T06) -------------------------------------
# The transhipment-review pipeline emits a static HTML file per ISO week
# under output/transhipments_<YYYY>-W<WW>.html. The two routes below
# expose them as JSON (file-listing + raw HTML body) so the Next.js
# /digest pages can render them inline.

_DIGEST_DIR = Path("output")
_DIGEST_PATTERN = re.compile(r"^transhipments_(\d{4})-W(\d{2})\.html$")


def _list_digest_files() -> list[tuple[str, Path]]:
    """Returns (isoweek, path) tuples in newest-first order."""
    if not _DIGEST_DIR.is_dir():
        return []
    out: list[tuple[str, Path]] = []
    for p in _DIGEST_DIR.iterdir():
        if not p.is_file():
            continue
        m = _DIGEST_PATTERN.match(p.name)
        if not m:
            continue
        out.append((f"{m.group(1)}-W{m.group(2)}", p))
    out.sort(key=lambda t: t[0], reverse=True)
    return out


@app.get("/api/digests", response_model=DigestsListResponse)
async def list_digests(limit: int = Query(20, ge=1, le=200)) -> dict[str, Any]:
    items: list[dict[str, Any]] = []
    for isoweek, path in _list_digest_files()[:limit]:
        st = path.stat()
        items.append(
            {
                "isoweek": isoweek,
                "filename": path.name,
                "size": st.st_size,
                "generated_at": datetime.fromtimestamp(st.st_mtime, UTC).isoformat(),
            }
        )
    return {"count": len(items), "digests": items}


@app.get("/api/digests/{isoweek}", response_model=DigestDetailResponse)
async def get_digest(isoweek: str) -> dict[str, Any]:
    if not re.match(r"^\d{4}-W\d{2}$", isoweek):
        raise HTTPException(400, "isoweek must look like YYYY-Www (e.g. 2026-W17)")
    path = _DIGEST_DIR / f"transhipments_{isoweek}.html"
    if not path.is_file():
        raise HTTPException(404, f"no digest for {isoweek}")
    html = path.read_text(encoding="utf-8")
    st = path.stat()
    return {
        "isoweek": isoweek,
        "html": html,
        "generated_at": datetime.fromtimestamp(st.st_mtime, UTC).isoformat(),
        "size": st.st_size,
    }


# ---------- Public contributions (P3-T05) -------------------------------


@app.post("/api/contributions")
@limiter.limit(os.getenv("KRILL_RATE_LIMIT_CONTRIBUTE", "5/hour"))
async def submit_public_contribution(
    request: Request, response: Response
) -> dict[str, Any]:
    """Public form submission. multipart/form-data with optional photo."""
    from .services.contributions_store import (
        ContributionError,
        ContributionInput,
        PhotoBlob,
        submit_contribution,
    )

    try:
        form = await request.form()
    except Exception as exc:  # pragma: no cover — fastapi handles malformed
        raise HTTPException(400, f"invalid form data: {exc}") from exc

    def _str(key: str) -> str | None:
        v = form.get(key)
        if v is None:
            return None
        s = str(v).strip()
        return s or None

    def _float(key: str) -> float | None:
        v = _str(key)
        if v is None:
            return None
        try:
            return float(v)
        except ValueError as exc:
            raise HTTPException(422, f"invalid {key}: {exc}") from exc

    observed_at_raw = _str("observed_at")
    observed_at: datetime | None = None
    if observed_at_raw:
        try:
            observed_at = datetime.fromisoformat(observed_at_raw.replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(422, f"invalid observed_at: {exc}") from exc

    photo_blob: PhotoBlob | None = None
    upload = form.get("photo")
    # FastAPI/Starlette gives us either a string or an UploadFile.
    if upload is not None and hasattr(upload, "read"):
        data = await upload.read()  # type: ignore[union-attr]
        if data:
            photo_blob = PhotoBlob(
                filename=str(getattr(upload, "filename", None) or "photo.bin"),
                content_type=str(
                    getattr(upload, "content_type", None) or "application/octet-stream"
                ),
                data=data,
            )

    payload = ContributionInput(
        category=_str("category") or "",
        description=_str("description") or "",
        contact_email=_str("contact_email"),
        contact_name=_str("contact_name"),
        vessel_name=_str("vessel_name"),
        vessel_imo=_str("vessel_imo"),
        vessel_mmsi=_str("vessel_mmsi"),
        observed_at=observed_at,
        observed_lat=_float("observed_lat"),
        observed_lon=_float("observed_lon"),
        photo=photo_blob,
    )

    store: Store = app.state.store
    try:
        result = await submit_contribution(store, payload)
    except ContributionError as exc:
        raise HTTPException(422, str(exc)) from exc
    return result


@app.get("/api/closures")
async def list_closures(
    subarea: str | None = Query(None, description="Filter by CCAMLR subarea (e.g. 48.1)"),
    active_only: bool = Query(False, description="Only return closures active today"),
) -> dict[str, Any]:
    """Curated CCAMLR fishery notifications & seasonal closures.

    Source-cited; the curated file is the canonical structured store. The
    optional live-fetch helper in :mod:`src.ccamlr_scraper` is best-effort
    and is not invoked in this endpoint to keep responses fast and offline.
    """
    closures: CcamlrClosureFile = app.state.closures
    items = closures.for_subarea(subarea) if subarea else list(closures.closures)
    if active_only:
        items = [c for c in items if c.is_active_on()]
    items = sorted(items, key=lambda c: c.start_date, reverse=True)
    return {
        "metadata": closures.metadata.model_dump(),
        "count": len(items),
        "closures": [c.model_dump() for c in items],
    }


@app.get("/api/stats", response_model=StatsResponse)
async def stats() -> dict[str, Any]:
    """Headline numbers for the dashboard footer / shareable summary."""
    fleet: Fleet = app.state.fleet
    store: Store = app.state.store
    statuses = store.all_status()
    by_sev: dict[str, int] = {}
    in_mpa = 0
    in_buffer = 0
    fishing_zones = 0
    last_seen: str | None = None
    for s in statuses:
        sev = s.get("severity") or "UNKNOWN"
        by_sev[sev] = by_sev.get(sev, 0) + 1
        zones = s.get("current_zones") or []
        if any(z.startswith("MPA-") for z in zones):
            in_mpa += 1
        if any(z.startswith("BUFFER-") or z.startswith("D1MPA-") for z in zones):
            in_buffer += 1
        if any(z in ("48.1", "48.2", "48.3", "48.4") for z in zones):
            fishing_zones += 1
        ts = s.get("last_ts")
        if ts and (last_seen is None or str(ts) > str(last_seen)):
            last_seen = str(ts)
    gen_at, _ = store.load_profiles()
    ownership_pending = sum(1 for v in fleet.vessels if v.ownership_pending)
    return {
        "fleet_size": len(fleet.vessels),
        "tracked": sum(1 for s in statuses if s.get("last_lat") is not None),
        "by_severity": by_sev,
        "in_mpa": in_mpa,
        "in_penguin_buffer": in_buffer,
        "in_ccamlr_subarea": fishing_zones,
        "ownership_pending": ownership_pending,
        "last_position_seen_at": last_seen,
        "gfw_snapshot_at": gen_at.isoformat() if gen_at else None,
        "generated_at": datetime.now(UTC).isoformat(),
    }


@app.get("/api/transhipments")
async def transhipments(
    days: int = Query(7, ge=1, le=90, description="lookback window in days"),
    tier: str | None = Query(
        None,
        pattern="^(NORMAL|FLAGGED|CRITICAL)$",
        description="optional tier filter",
    ),
    subarea: str | None = Query(
        None,
        description="optional CCAMLR subarea filter (e.g. '48.1')",
    ),
) -> dict[str, Any]:
    """Run the transhipment detector live over the krill fleet.

    Mirrors the CLI ``--mode transhipment-review`` but returns JSON for the
    investigator UI. Underlying GFW fetches are cached by GFWClient (TTL set
    by ``CACHE_TTL_SECONDS`` env, default 6h), so repeated calls within the
    TTL are fast.
    """
    fleet: Fleet = app.state.fleet
    until = datetime.now(UTC)
    since = until - timedelta(days=days)

    # Lazy-init the detector once per app process; it's stateless besides
    # config files loaded on construction.
    detector = getattr(app.state, "transhipment_detector", None)
    if detector is None:
        from server.zones import ZoneIndex
        detector = TranshipmentDetector(zones=ZoneIndex())
        app.state.transhipment_detector = detector

    async with GFWClient(cache_ttl_seconds=int(os.getenv("CACHE_TTL_SECONDS", "21600"))) as client:
        scored = await score_fleet_window_async(
            detector,
            fleet.vessels,
            search_vessel=client.search_vessel,
            get_encounters=client.get_encounters,
            get_ais_gaps=client.get_ais_gaps,
            since=since,
            until=until,
        )

    # Apply optional client-side filters before serialisation.
    filtered = scored
    if tier:
        filtered = [s for s in filtered if s.tier == tier]
    if subarea:
        filtered = [s for s in filtered if s.subarea == subarea]

    return {
        "since": since.isoformat(),
        "until": until.isoformat(),
        "days": days,
        "filters": {"tier": tier, "subarea": subarea},
        "summary": transhipment_summarise(scored),
        "encounters": [s.to_dict() for s in filtered],
        "thresholds": {"flagged": TIER_FLAGGED, "critical": TIER_CRITICAL},
        "generated_at": datetime.now(UTC).isoformat(),
    }


@app.get("/api/stream")
async def stream(request: Request) -> StreamingResponse:
    """Server-Sent Events: one stream of position/event/vessel updates.

    Heartbeat every 15s keeps proxies and Fly.io edge from tearing down idle
    connections; the client treats `:keepalive\\n\\n` as a no-op.
    """
    bus: EventBus = app.state.bus

    async def gen():
        q = await bus.subscribe()
        try:
            yield f"event: hello\ndata: {{\"ts\":\"{datetime.now(UTC).isoformat()}\"}}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=15.0)
                except TimeoutError:
                    yield ": keepalive\n\n"
                    continue
                kind = msg.get("kind", "message")
                payload = json.dumps(msg.get("payload") or {}, default=str)
                yield f"event: {kind}\ndata: {payload}\n\n"
        finally:
            await bus.unsubscribe(q)

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


# ---------- Root redirect ------------------------------------------------
# The Next.js cockpit at WEB_BASE_URL is now the canonical UI. The FastAPI
# service stays headless (only /api/* + /docs). Hitting / forwards there
# in dev, falls back to the OpenAPI page when WEB_BASE_URL is unset.


@app.get("/", include_in_schema=False)
async def root_redirect() -> RedirectResponse:
    target = os.getenv("WEB_BASE_URL", "").strip().rstrip("/") or "/docs"
    return RedirectResponse(url=target, status_code=302)

