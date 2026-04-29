"""Discord / Slack webhook notifier for CRITICAL alerts.

Both webhooks are optional: if neither URL is configured, the module is a
silent no-op, useful in dry-run modes.

Two entry points:
* :func:`send_alerts`     — batches of offline ``GapAlert`` (GFW snapshot).
* :func:`send_live_alert` — single live event from the AIS worker
                            (MPA entry, severity escalation).

Per-mission routing
-------------------
Webhook URLs can be specialised by mission via env vars:

* ``DISCORD_WEBHOOK_URL_KRILL`` / ``DISCORD_WEBHOOK_URL_WHALING`` /
  ``DISCORD_WEBHOOK_URL_IUU_FISHING`` override ``DISCORD_WEBHOOK_URL``
  when the event's ``mission`` matches.
* Same pattern for ``SLACK_WEBHOOK_URL_*``.

If no per-mission URL is set, the generic one is used. If neither is set,
the alert is dropped silently.

Deep links
----------
``WEB_BASE_URL`` (default ``http://127.0.0.1:3000``) is prefixed onto vessel
deep links in the rich embed: ``/{locale}/vessels/{slug}``. Locale defaults
to ``en`` and can be overridden with ``WEB_DEFAULT_LOCALE``.
"""
from __future__ import annotations

import logging
import os
import time
from collections.abc import Iterable
from typing import Any

import httpx

from .ais_monitor import GapAlert

logger = logging.getLogger(__name__)

# In-process cooldown — same (vessel_slug, zone_id, kind) key is rate-limited
# so a vessel oscillating across an MPA boundary doesn't carpet-bomb webhooks.
_LAST_FIRED: dict[tuple[str, str, str], float] = {}
COOLDOWN_S = 600.0

# Severity → embed color (Discord uses int RGB).
_SEVERITY_COLOR: dict[str, int] = {
    "CRITICAL": 0xE63946,   # red
    "SUSPICIOUS": 0xF59E0B,  # amber
    "WATCH": 0x3B82F6,       # blue
    "NORMAL": 0x10B981,      # green
}

# Severity → Slack-friendly attachment color (string).
_SEVERITY_SLACK_COLOR: dict[str, str] = {
    "CRITICAL": "#e63946",
    "SUSPICIOUS": "#f59e0b",
    "WATCH": "#3b82f6",
    "NORMAL": "#10b981",
}


def _format_alert(a: GapAlert) -> str:
    """Render an alert as a one-line summary."""
    where = ", ".join(a.zones_entered) if a.zones_entered else "—"
    coord = (
        f"{a.start_lat:.2f},{a.start_lon:.2f}"
        if a.start_lat is not None and a.start_lon is not None
        else "?"
    )
    return (
        f"[{a.severity}] {a.vessel_name} — gap {a.duration_hours:.1f}h "
        f"from {a.start:%Y-%m-%d %H:%M}Z @ {coord} (zones: {where})"
    )


def _vessel_url(slug: str) -> str:
    """Build the deep link to a vessel detail page."""
    base = (os.getenv("WEB_BASE_URL") or "http://127.0.0.1:3000").rstrip("/")
    locale = os.getenv("WEB_DEFAULT_LOCALE") or "en"
    return f"{base}/{locale}/vessels/{slug}"


def _resolve_webhook(env_generic: str, mission: str | None) -> str:
    """Pick the most specific webhook URL available for this mission."""
    if mission:
        specialised = os.getenv(f"{env_generic}_{mission.upper()}")
        if specialised:
            return specialised
    return os.getenv(env_generic) or ""


async def _post_discord(url: str, payload: dict[str, Any]) -> None:
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()


async def _post_slack(url: str, payload: dict[str, Any]) -> None:
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()


async def send_alerts(
    alerts: Iterable[GapAlert],
    *,
    only_severities: tuple[str, ...] = ("CRITICAL",),
    discord_url: str | None = None,
    slack_url: str | None = None,
) -> int:
    """Push GFW gap alerts to configured webhooks.

    Args:
        alerts: Alerts to consider.
        only_severities: Tuple of severities to include.
        discord_url: Override env var ``DISCORD_WEBHOOK_URL``.
        slack_url: Override env var ``SLACK_WEBHOOK_URL``.

    Returns:
        Number of alerts dispatched.
    """
    discord = discord_url or os.getenv("DISCORD_WEBHOOK_URL") or ""
    slack = slack_url or os.getenv("SLACK_WEBHOOK_URL") or ""
    if not (discord or slack):
        return 0

    relevant = [a for a in alerts if a.severity in only_severities]
    if not relevant:
        return 0

    header = f"🦐 **krill-watch** — {len(relevant)} alert(s):"
    lines = [header] + [f"• {_format_alert(a)}" for a in relevant]
    body = "\n".join(lines)

    if discord:
        try:
            await _post_discord(discord, {"content": body})
        except Exception as exc:  # noqa: BLE001
            logger.warning("Discord webhook failed: %s", exc)
    if slack:
        try:
            await _post_slack(slack, {"text": body})
        except Exception as exc:  # noqa: BLE001
            logger.warning("Slack webhook failed: %s", exc)

    return len(relevant)


def _discord_embed_for_event(event: dict[str, Any]) -> dict[str, Any]:
    """Build a Discord rich embed for a live event."""
    name = event.get("vessel_name") or event.get("vessel_slug") or "vessel"
    sev = event.get("severity") or "—"
    kind = event.get("event_type") or "EVENT"
    zone = event.get("zone_name") or event.get("zone_id") or ""
    mission = event.get("mission") or "krill"
    lat = event.get("lat")
    lon = event.get("lon")
    coord = (
        f"{lat:.4f}°, {lon:.4f}°"
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float))
        else None
    )
    ts = event.get("ts") or ""
    payload = event.get("payload") or {}
    description_bits = [f"**{kind}**"]
    if zone:
        description_bits.append(f"in **{zone}**")
    if kind == "SEVERITY_CHANGED" and payload:
        description_bits.append(f"({payload.get('from')} → {payload.get('to')})")

    fields = [
        {"name": "Severity", "value": sev, "inline": True},
        {"name": "Mission", "value": mission, "inline": True},
    ]
    if coord:
        fields.append({"name": "Position", "value": coord, "inline": True})
    if ts:
        fields.append({"name": "Timestamp", "value": ts, "inline": False})

    embed = {
        "title": f"🚨 {name}",
        "url": _vessel_url(event.get("vessel_slug", "")),
        "description": " ".join(description_bits),
        "color": _SEVERITY_COLOR.get(sev, 0x6B7280),
        "fields": fields,
        "footer": {"text": "krill-watch · maritime OSINT"},
    }
    return embed


def _slack_blocks_for_event(event: dict[str, Any]) -> dict[str, Any]:
    """Build a Slack ``attachments`` payload for a live event.

    Slack supports legacy attachments with a colour stripe — perfect for
    severity-tinted alerts. We add an Action button linking to the vessel
    detail page.
    """
    name = event.get("vessel_name") or event.get("vessel_slug") or "vessel"
    sev = event.get("severity") or "—"
    kind = event.get("event_type") or "EVENT"
    zone = event.get("zone_name") or event.get("zone_id") or ""
    mission = event.get("mission") or "krill"
    lat = event.get("lat")
    lon = event.get("lon")
    coord = (
        f"{lat:.4f}°, {lon:.4f}°"
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float))
        else "—"
    )
    ts = event.get("ts") or ""
    url = _vessel_url(event.get("vessel_slug", ""))

    fallback = f"[{sev}] {name} · {kind}" + (f" · {zone}" if zone else "")
    attachment = {
        "color": _SEVERITY_SLACK_COLOR.get(sev, "#6b7280"),
        "fallback": fallback,
        "title": f"🚨 {name}",
        "title_link": url,
        "text": f"*{kind}*" + (f" in *{zone}*" if zone else ""),
        "fields": [
            {"title": "Severity", "value": sev, "short": True},
            {"title": "Mission", "value": mission, "short": True},
            {"title": "Position", "value": coord, "short": True},
            {"title": "Timestamp", "value": ts, "short": True},
        ],
        "footer": "krill-watch · maritime OSINT",
    }
    return {"text": fallback, "attachments": [attachment]}


def _incident_url_for_event(event: dict[str, Any]) -> str | None:
    """Build the public /incident/<slug> URL when the event has the
    fields the slug generator needs. Mirrors the logic in
    server.services.incident_emitter.make_slug so the link rendered
    in Discord/Slack matches the page that just got generated.

    Returns None when:
    - the event isn't of a kind that gets an incident page (only
      ZONE_ENTERED / TRANSHIPMENT_DETECTED today),
    - the timestamp is missing or unparseable,
    - NEXTJS_BASE_URL isn't configured (so we can't build a real link).
    """
    kind = event.get("event_type") or ""
    if kind not in ("ZONE_ENTERED", "TRANSHIPMENT_DETECTED"):
        return None
    base = (os.getenv("NEXTJS_BASE_URL") or "").rstrip("/")
    if not base:
        return None
    vessel_slug = event.get("vessel_slug")
    if not vessel_slug:
        return None
    ts_raw = event.get("ts")
    if not ts_raw:
        return None
    try:
        from datetime import datetime as _dt

        ts = _dt.fromisoformat(str(ts_raw).replace("Z", "+00:00"))
    except (ValueError, TypeError):
        return None
    from server.services.incident_emitter import make_slug

    zone_code = event.get("zone_id")
    slug = make_slug(str(vessel_slug), kind, zone_code, ts)
    locale = (os.getenv("WEB_DEFAULT_LOCALE") or "en").strip().lower()
    if locale not in {"fr", "en"}:
        locale = "en"
    return f"{base}/{locale}/incident/{slug}"


def _fmt_live_event(event: dict[str, Any]) -> str:
    """Plain-text fallback used by tests and non-rich webhooks."""
    name = event.get("vessel_name") or event.get("vessel_slug") or "vessel"
    sev = event.get("severity") or "—"
    kind = event.get("event_type") or "EVENT"
    zone = event.get("zone_name") or event.get("zone_id") or ""
    lat = event.get("lat")
    lon = event.get("lon")
    coord = (
        f"{lat:.2f}, {lon:.2f}"
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float))
        else "?"
    )
    ts = event.get("ts") or ""
    payload = event.get("payload") or {}
    extra = ""
    if kind == "SEVERITY_CHANGED" and payload:
        extra = f" ({payload.get('from')} → {payload.get('to')})"
    base = (
        f"🚨 [{sev}] {name} — {kind}"
        f"{(' · ' + zone) if zone else ''}{extra} @ {coord} · {ts}"
    )
    incident_url = _incident_url_for_event(event)
    return f"{base}\n{incident_url}" if incident_url else base


async def send_live_alert(
    event: dict[str, Any],
    *,
    discord_url: str | None = None,
    slack_url: str | None = None,
) -> bool:
    """Notify on a single high-severity live event.

    Returns True if dispatched, False if filtered (low severity, on cooldown,
    or no webhook configured).
    """
    sev = event.get("severity")
    kind = event.get("event_type", "")
    if sev != "CRITICAL":
        return False
    # Only the events worth waking someone up for.
    if kind not in ("ZONE_ENTERED", "SEVERITY_CHANGED"):
        return False

    mission = event.get("mission") or "krill"
    discord = discord_url or _resolve_webhook("DISCORD_WEBHOOK_URL", mission)
    slack = slack_url or _resolve_webhook("SLACK_WEBHOOK_URL", mission)
    if not (discord or slack):
        return False

    key = (event.get("vessel_slug", ""), event.get("zone_id", "") or "", kind)
    now = time.monotonic()
    last = _LAST_FIRED.get(key, float("-inf"))
    if now - last < COOLDOWN_S:
        logger.debug("notifier cooldown skip for %s", key)
        return False
    _LAST_FIRED[key] = now

    if discord:
        try:
            await _post_discord(
                discord,
                {
                    "content": _fmt_live_event(event),
                    "embeds": [_discord_embed_for_event(event)],
                },
            )
        except Exception as exc:  # noqa: BLE001
            logger.warning("Discord webhook failed: %s", exc)
    if slack:
        try:
            await _post_slack(slack, _slack_blocks_for_event(event))
        except Exception as exc:  # noqa: BLE001
            logger.warning("Slack webhook failed: %s", exc)
    return True
