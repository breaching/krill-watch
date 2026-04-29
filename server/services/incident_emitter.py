"""Auto-detected incident emission (P3-T01).

The Python pipeline (zone_monitor, transhipment_detector, P3-T07) calls
:func:`emit_incident` whenever a fresh detection lands. The function:

1. Builds a deterministic slug matching ``web/lib/incident-slug.ts``.
2. Upserts the incident row into ``incidents_auto`` (DuckDB).
3. POSTs to the Next.js ``/api/revalidate`` webhook with the shared
   ``KRILL_REVALIDATE_SECRET`` so the corresponding ``/incident/<slug>``
   page is regenerated within seconds.

Failure modes are non-fatal: if the webhook is unreachable or the
secret is missing, the incident still lives in DuckDB and the next
revalidate call (manual or automated) will pick it up.
"""
from __future__ import annotations

import logging
import os
import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any

import httpx

from server.store import Store

logger = logging.getLogger(__name__)


VALID_EVENT_TYPES = {
    "ZONE_ENTERED",
    "AIS_GAP_OPENED",
    "TRANSHIPMENT_DETECTED",
    "SEVERITY_CHANGED",
}


def _kebab(value: str) -> str:
    """Mirror of the TS-side `kebab` in incident-slug.ts."""
    s = value.lower()
    s = re.sub(r"[_\s.]+", "-", s)
    s = re.sub(r"[^a-z0-9-]+", "-", s)
    s = re.sub(r"-+", "-", s)
    return s.strip("-")


def make_slug(
    vessel_slug: str,
    event_type: str,
    zone_code: str | None,
    detected_at: datetime,
) -> str:
    """Deterministic slug — keep aligned with web/lib/incident-slug.ts."""
    date_part = detected_at.strftime("%Y-%m-%d")
    parts = [date_part, _kebab(vessel_slug), _kebab(event_type)]
    if zone_code:
        parts.append(_kebab(zone_code))
    return "-".join(p for p in parts if p)


@dataclass
class IncidentPayload:
    vessel_slug: str
    vessel_name: str
    vessel_flag: str | None
    event_type: str
    zone_code: str | None
    severity: str
    detected_at: datetime
    score: float | None = None
    position_lat: float | None = None
    position_lon: float | None = None
    details: dict[str, Any] | None = None
    sources: list[Any] | None = None

    def slug(self) -> str:
        return make_slug(self.vessel_slug, self.event_type, self.zone_code, self.detected_at)


def upsert_incident(store: Store, payload: IncidentPayload) -> str:
    """Persist (or update) the incident row. Returns the slug."""
    if payload.event_type not in VALID_EVENT_TYPES:
        raise ValueError(
            f"unknown event_type {payload.event_type!r} (allowed: {sorted(VALID_EVENT_TYPES)})"
        )
    slug = payload.slug()
    store.upsert_incident_auto(
        slug=slug,
        detected_at=payload.detected_at,
        vessel_slug=payload.vessel_slug,
        vessel_name=payload.vessel_name,
        vessel_flag=payload.vessel_flag,
        event_type=payload.event_type,
        zone_code=payload.zone_code,
        severity=payload.severity,
        score=payload.score,
        position_lat=payload.position_lat,
        position_lon=payload.position_lon,
        details=payload.details,
        sources=payload.sources,
    )
    return slug


async def trigger_revalidate(slug: str, *, client: httpx.AsyncClient | None = None) -> bool:
    """POST to the Next.js webhook so /incident/<slug> regenerates.

    Returns True on a 2xx, False otherwise. Soft-fail by design: the
    incident is already persisted before this is called, so a failed
    webhook only delays the page regeneration, never loses data.
    """
    base = (os.getenv("NEXTJS_BASE_URL") or "").rstrip("/")
    secret = os.getenv("KRILL_REVALIDATE_SECRET") or ""
    if not base or not secret:
        logger.warning(
            "revalidate skipped — NEXTJS_BASE_URL or KRILL_REVALIDATE_SECRET unset"
        )
        return False

    url = f"{base}/api/revalidate"
    payload = {"slug": slug, "secret": secret}
    own_client = client is None
    cli = client or httpx.AsyncClient(timeout=5.0)
    try:
        resp = await cli.post(url, json=payload)
        if resp.status_code // 100 != 2:
            logger.warning("revalidate %s returned %s", slug, resp.status_code)
            return False
        return True
    except httpx.HTTPError as exc:
        logger.warning("revalidate %s failed: %s", slug, exc)
        return False
    finally:
        if own_client:
            await cli.aclose()


async def emit_incident(
    store: Store,
    payload: IncidentPayload,
    *,
    client: httpx.AsyncClient | None = None,
) -> str:
    """Convenience: persist + revalidate. Returns the slug regardless of
    whether the webhook succeeded."""
    slug = upsert_incident(store, payload)
    ok = await trigger_revalidate(slug, client=client)
    if ok:
        store.mark_incident_revalidated(slug)
    return slug


def transhipment_incident_payload(
    encounter: dict[str, Any],
    *,
    fallback_ts: datetime | None = None,
) -> IncidentPayload | None:
    """Build an :class:`IncidentPayload` from a transhipment scorer result.

    The TranshipmentDetector emits dict-like ``ScoredEncounter`` objects;
    this helper translates those into the canonical IncidentPayload shape
    so the batch processor can call ``emit_incident`` per encounter.

    Returns None when the score is below the FLAGGED tier (0.50) — only
    score-meaningful encounters get a public page.
    """
    from datetime import UTC

    score = float(encounter.get("score") or 0.0)
    if score < 0.50:
        return None
    vessel_slug = encounter.get("primary_vessel_slug") or encounter.get("vessel_slug")
    vessel_name = encounter.get("primary_vessel_name") or encounter.get("vessel_name")
    if not vessel_slug or not vessel_name:
        return None
    ts_raw = encounter.get("encounter_ts") or encounter.get("ts")
    if isinstance(ts_raw, datetime):
        ts = ts_raw
    elif isinstance(ts_raw, str):
        try:
            ts = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
        except ValueError:
            ts = fallback_ts or datetime.now(UTC)
    else:
        ts = fallback_ts or datetime.now(UTC)

    severity = "CRITICAL" if score >= 0.75 else "SUSPICIOUS"
    return IncidentPayload(
        vessel_slug=str(vessel_slug),
        vessel_name=str(vessel_name),
        vessel_flag=encounter.get("primary_vessel_flag") or encounter.get("flag"),
        event_type="TRANSHIPMENT_DETECTED",
        zone_code=None,
        severity=severity,
        score=score,
        position_lat=encounter.get("encounter_lat") or encounter.get("lat"),
        position_lon=encounter.get("encounter_lon") or encounter.get("lon"),
        detected_at=ts,
        details={
            "partner_slug": encounter.get("partner_slug"),
            "partner_name": encounter.get("partner_name"),
            "duration_h": encounter.get("duration_h"),
            "is_reefer": encounter.get("is_reefer"),
            "signals": encounter.get("signals"),
        },
        sources=[
            {
                "url": "https://globalfishingwatch.org/our-apis/",
                "title": "Vessel profiles — Global Fishing Watch",
            },
            {
                "url": "https://aisstream.io/",
                "title": "Public AIS via AISStream.io",
            },
        ],
    )
