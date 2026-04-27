"""Unit tests for the live + offline notifier paths."""
from __future__ import annotations

import asyncio
import time

import pytest

from src import notifier


@pytest.fixture(autouse=True)
def _reset_cooldown():
    notifier._LAST_FIRED.clear()
    yield
    notifier._LAST_FIRED.clear()


@pytest.fixture
def captured(monkeypatch):
    """Capture every webhook payload sent during a test."""
    calls: list[tuple[str, str]] = []

    async def fake_discord(url: str, content: str) -> None:
        calls.append(("discord", content))

    async def fake_slack(url: str, content: str) -> None:
        calls.append(("slack", content))

    monkeypatch.setattr(notifier, "_post_discord", fake_discord)
    monkeypatch.setattr(notifier, "_post_slack", fake_slack)
    return calls


def _live_event(severity="CRITICAL", kind="ZONE_ENTERED", zone="MPA-SOISS"):
    return {
        "vessel_slug": "x",
        "vessel_name": "X",
        "ts": "2026-04-27T12:00:00Z",
        "event_type": kind,
        "zone_id": zone,
        "zone_name": zone,
        "severity": severity,
        "lat": -60.5,
        "lon": -43.0,
    }


def test_live_alert_skipped_without_webhook(captured):
    sent = asyncio.run(notifier.send_live_alert(_live_event(), discord_url="", slack_url=""))
    assert sent is False
    assert captured == []


def test_live_alert_skipped_for_low_severity(captured):
    sent = asyncio.run(notifier.send_live_alert(
        _live_event(severity="WATCH"), discord_url="https://example/d"))
    assert sent is False
    assert captured == []


def test_live_alert_dispatches_for_critical(captured):
    sent = asyncio.run(notifier.send_live_alert(
        _live_event(), discord_url="https://example/d", slack_url="https://example/s"))
    assert sent is True
    kinds = [c[0] for c in captured]
    assert "discord" in kinds and "slack" in kinds
    assert "CRITICAL" in captured[0][1]
    assert "MPA-SOISS" in captured[0][1]


def test_live_alert_cooldown_dedups(captured):
    ev = _live_event()
    a = asyncio.run(notifier.send_live_alert(ev, discord_url="https://example/d"))
    b = asyncio.run(notifier.send_live_alert(ev, discord_url="https://example/d"))
    assert a is True
    assert b is False  # second call is rate-limited
    assert len(captured) == 1


def test_live_alert_severity_changed_only_when_critical(captured):
    ev = _live_event(severity="CRITICAL", kind="SEVERITY_CHANGED", zone="")
    ev["payload"] = {"from": "WATCH", "to": "CRITICAL"}
    sent = asyncio.run(notifier.send_live_alert(ev, discord_url="https://example/d"))
    assert sent is True
    body = captured[0][1]
    assert "WATCH → CRITICAL" in body or "WATCH" in body and "CRITICAL" in body


def test_live_alert_ignores_zone_left(captured):
    ev = _live_event(kind="ZONE_LEFT")
    sent = asyncio.run(notifier.send_live_alert(ev, discord_url="https://example/d"))
    assert sent is False  # we don't wake people up for "left the MPA"


def test_offline_send_alerts_short_circuit_no_webhooks(captured):
    sent = asyncio.run(notifier.send_alerts([], discord_url="", slack_url=""))
    assert sent == 0
    assert captured == []


def test_zone_oscillation_fires_once(captured):
    """50 ZONE_ENTERED for the same (slug, zone) → exactly one webhook."""
    async def _hammer() -> int:
        fired = 0
        for _ in range(50):
            ok = await notifier.send_live_alert(
                _live_event(kind="ZONE_ENTERED"),
                discord_url="https://example/d",
            )
            if ok:
                fired += 1
        return fired

    fired = asyncio.run(_hammer())
    assert fired == 1
    assert len(captured) == 1


def test_severity_changed_cooldown_dedups(captured):
    """Repeated SEVERITY_CHANGED on the same vessel collapses to one alert."""
    ev = _live_event(severity="CRITICAL", kind="SEVERITY_CHANGED", zone="")
    ev["payload"] = {"from": "WATCH", "to": "CRITICAL"}

    async def _hammer() -> list[bool]:
        results = []
        for _ in range(20):
            results.append(
                await notifier.send_live_alert(ev, discord_url="https://example/d")
            )
        return results

    results = asyncio.run(_hammer())
    assert results[0] is True
    assert all(r is False for r in results[1:])
    assert len(captured) == 1
