"""Discord / Slack webhook notifier for CRITICAL alerts.

Both webhooks are optional: if neither URL is configured, the module is a
silent no-op, useful in dry-run modes.

Two entry points:
* :func:`send_alerts`     — batches of offline ``GapAlert`` (GFW snapshot).
* :func:`send_live_alert` — single live event from the AIS worker
                            (MPA entry, severity escalation).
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


async def _post_discord(url: str, content: str) -> None:
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(url, json={"content": content})
        resp.raise_for_status()


async def _post_slack(url: str, content: str) -> None:
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(url, json={"text": content})
        resp.raise_for_status()


async def send_alerts(
    alerts: Iterable[GapAlert],
    *,
    only_severities: tuple[str, ...] = ("CRITICAL",),
    discord_url: str | None = None,
    slack_url: str | None = None,
) -> int:
    """Push alerts to configured webhooks.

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
            await _post_discord(discord, body)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Discord webhook failed: %s", exc)
    if slack:
        try:
            await _post_slack(slack, body)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Slack webhook failed: %s", exc)

    return len(relevant)


def _fmt_live_event(event: dict[str, Any]) -> str:
    name = event.get("vessel_name") or event.get("vessel_slug") or "vessel"
    sev = event.get("severity") or "—"
    kind = event.get("event_type") or "EVENT"
    zone = event.get("zone_name") or event.get("zone_id") or ""
    lat = event.get("lat")
    lon = event.get("lon")
    coord = f"{lat:.2f}, {lon:.2f}" if isinstance(lat, (int, float)) and isinstance(lon, (int, float)) else "?"
    ts = event.get("ts") or ""
    payload = event.get("payload") or {}
    extra = ""
    if kind == "SEVERITY_CHANGED" and payload:
        extra = f" ({payload.get('from')} → {payload.get('to')})"
    return f"🚨 [{sev}] {name} — {kind}{(' · ' + zone) if zone else ''}{extra} @ {coord} · {ts}"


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

    discord = discord_url or os.getenv("DISCORD_WEBHOOK_URL") or ""
    slack = slack_url or os.getenv("SLACK_WEBHOOK_URL") or ""
    if not (discord or slack):
        return False

    key = (event.get("vessel_slug", ""), event.get("zone_id", "") or "", kind)
    now = time.monotonic()
    last = _LAST_FIRED.get(key, float("-inf"))
    if now - last < COOLDOWN_S:
        logger.debug("notifier cooldown skip for %s", key)
        return False
    _LAST_FIRED[key] = now

    body = _fmt_live_event(event)
    if discord:
        try:
            await _post_discord(discord, body)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Discord webhook failed: %s", exc)
    if slack:
        try:
            await _post_slack(slack, body)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Slack webhook failed: %s", exc)
    return True
