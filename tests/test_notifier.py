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
    """Capture every webhook payload sent during a test.

    Stored as ``(target, payload_str)`` where ``payload_str`` is the JSON-ish
    string representation — lets old assertions continue to grep for substrings
    (``"CRITICAL"``, ``"MPA-SOISS"``, etc.) regardless of whether the payload
    is a plain-text content string or a rich embed dict.
    """
    calls: list[tuple[str, str]] = []

    async def fake_discord(url, payload) -> None:
        calls.append(("discord", str(payload)))

    async def fake_slack(url, payload) -> None:
        calls.append(("slack", str(payload)))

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


def test_rich_discord_embed_includes_deep_link_and_mission(captured, monkeypatch):
    """The Discord payload contains an embed with the vessel deep-link URL and mission tag."""
    monkeypatch.setenv("WEB_BASE_URL", "https://krill-watch.example.org")
    monkeypatch.setenv("WEB_DEFAULT_LOCALE", "en")
    ev = _live_event()
    ev["vessel_slug"] = "antarctic_endurance"
    ev["mission"] = "krill"
    sent = asyncio.run(notifier.send_live_alert(ev, discord_url="https://example/d"))
    assert sent is True
    payload_str = next(c[1] for c in captured if c[0] == "discord")
    assert "embeds" in payload_str
    assert "https://krill-watch.example.org/en/vessels/antarctic_endurance" in payload_str
    assert "krill" in payload_str.lower()


def test_per_mission_webhook_routing(captured, monkeypatch):
    """When DISCORD_WEBHOOK_URL_WHALING is set, whaling events route there instead of generic."""
    monkeypatch.setenv("DISCORD_WEBHOOK_URL", "https://generic.example/hook")
    monkeypatch.setenv("DISCORD_WEBHOOK_URL_WHALING", "https://whaling.example/hook")
    captured_urls: list[str] = []

    async def capture_url(url, payload) -> None:
        captured_urls.append(url)

    monkeypatch.setattr(notifier, "_post_discord", capture_url)
    ev = _live_event()
    ev["mission"] = "whaling"
    sent = asyncio.run(notifier.send_live_alert(ev))
    assert sent is True
    assert captured_urls == ["https://whaling.example/hook"]


def test_per_mission_falls_back_to_generic(captured, monkeypatch):
    """If no per-mission URL set, generic DISCORD_WEBHOOK_URL is used."""
    monkeypatch.setenv("DISCORD_WEBHOOK_URL", "https://generic.example/hook")
    monkeypatch.delenv("DISCORD_WEBHOOK_URL_WHALING", raising=False)
    captured_urls: list[str] = []

    async def capture_url(url, payload) -> None:
        captured_urls.append(url)

    monkeypatch.setattr(notifier, "_post_discord", capture_url)
    ev = _live_event()
    ev["mission"] = "whaling"
    sent = asyncio.run(notifier.send_live_alert(ev))
    assert sent is True
    assert captured_urls == ["https://generic.example/hook"]
