"""Tests for P3-T01 — auto-detected incident emission.

Covers:
- Slug determinism (and parity with the TS algorithm)
- DuckDB upsert idempotency on the `incidents_auto` table
- Webhook short-circuiting when env vars are missing
- Webhook success path stamps `revalidated_at`
- Soft-fail when the front-end returns 5xx (incident still persisted)
"""
from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path

import httpx
import pytest

from server.services.incident_emitter import (
    IncidentPayload,
    emit_incident,
    make_slug,
    trigger_revalidate,
    upsert_incident,
)
from server.store import Store


# ---------- Slug determinism --------------------------------------------


def test_slug_is_deterministic() -> None:
    args = dict(
        vessel_slug="antarctic-endurance",
        event_type="ZONE_ENTERED",
        zone_code="48.1",
        detected_at=datetime(2026, 4, 28, 14, 0, tzinfo=UTC),
    )
    s1 = make_slug(**args)
    s2 = make_slug(**args)
    assert s1 == s2 == "2026-04-28-antarctic-endurance-zone-entered-48-1"


def test_slug_kebabs_uppercase_and_punct() -> None:
    s = make_slug(
        vessel_slug="Long Da Yu 588",
        event_type="AIS_GAP_OPENED",
        zone_code=None,
        detected_at=datetime(2026, 1, 5, tzinfo=UTC),
    )
    assert s == "2026-01-05-long-da-yu-588-ais-gap-opened"


def test_slug_omits_zone_when_none() -> None:
    s = make_slug(
        vessel_slug="boat",
        event_type="TRANSHIPMENT_DETECTED",
        zone_code=None,
        detected_at=datetime(2026, 4, 1, tzinfo=UTC),
    )
    assert s == "2026-04-01-boat-transhipment-detected"


# ---------- Upsert ------------------------------------------------------


def _payload(**overrides) -> IncidentPayload:
    base = dict(
        vessel_slug="antarctic-endurance",
        vessel_name="Antarctic Endurance",
        vessel_flag="NO",
        event_type="ZONE_ENTERED",
        zone_code="48.1",
        severity="CRITICAL",
        score=0.83,
        position_lat=-53.96,
        position_lon=-36.72,
        detected_at=datetime(2026, 4, 28, 14, 0, tzinfo=UTC),
        details={"k": "v"},
        sources=[{"type": "AIS", "url": "https://example.org/p"}],
    )
    base.update(overrides)
    return IncidentPayload(**base)


def test_upsert_inserts_then_updates(tmp_path: Path) -> None:
    store = Store(tmp_path / "i.duckdb")
    try:
        upsert_incident(store, _payload(severity="WATCH"))
        upsert_incident(store, _payload(severity="CRITICAL"))  # same slug
        rows = store.list_incidents_auto(limit=10)
        assert len(rows) == 1
        assert rows[0]["severity"] == "CRITICAL"
        assert rows[0]["details"] == {"k": "v"}
        assert rows[0]["sources"][0]["type"] == "AIS"
    finally:
        store.close()


def test_upsert_rejects_unknown_event_type(tmp_path: Path) -> None:
    store = Store(tmp_path / "i.duckdb")
    try:
        with pytest.raises(ValueError, match="unknown event_type"):
            upsert_incident(store, _payload(event_type="NUCLEAR_LAUNCH"))
    finally:
        store.close()


def test_get_incident_returns_none_for_missing(tmp_path: Path) -> None:
    store = Store(tmp_path / "i.duckdb")
    try:
        assert store.get_incident_auto("does-not-exist") is None
    finally:
        store.close()


def test_list_incidents_filters_by_vessel(tmp_path: Path) -> None:
    store = Store(tmp_path / "i.duckdb")
    try:
        upsert_incident(store, _payload(vessel_slug="vessel-a", vessel_name="A"))
        upsert_incident(
            store,
            _payload(
                vessel_slug="vessel-b",
                vessel_name="B",
                event_type="AIS_GAP_OPENED",
                zone_code=None,
            ),
        )
        rows = store.list_incidents_auto(vessel="vessel-a")
        assert len(rows) == 1
        assert rows[0]["vessel_slug"] == "vessel-a"
    finally:
        store.close()


# ---------- Webhook -----------------------------------------------------


@pytest.mark.asyncio
async def test_revalidate_skipped_when_env_missing(monkeypatch) -> None:
    monkeypatch.delenv("NEXTJS_BASE_URL", raising=False)
    monkeypatch.delenv("KRILL_REVALIDATE_SECRET", raising=False)
    ok = await trigger_revalidate("any-slug")
    assert ok is False


@pytest.mark.asyncio
async def test_revalidate_success(monkeypatch) -> None:
    monkeypatch.setenv("NEXTJS_BASE_URL", "http://nextjs.test")
    monkeypatch.setenv("KRILL_REVALIDATE_SECRET", "shh")

    captured: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["body"] = request.content.decode()
        return httpx.Response(200, json={"revalidated": True})

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as cli:
        ok = await trigger_revalidate("the-slug", client=cli)

    assert ok is True
    assert captured["url"] == "http://nextjs.test/api/revalidate"
    assert "the-slug" in captured["body"]
    assert "shh" in captured["body"]


@pytest.mark.asyncio
async def test_revalidate_returns_false_on_5xx(monkeypatch) -> None:
    monkeypatch.setenv("NEXTJS_BASE_URL", "http://nextjs.test")
    monkeypatch.setenv("KRILL_REVALIDATE_SECRET", "shh")

    transport = httpx.MockTransport(lambda r: httpx.Response(500))
    async with httpx.AsyncClient(transport=transport) as cli:
        ok = await trigger_revalidate("x", client=cli)
    assert ok is False


@pytest.mark.asyncio
async def test_emit_incident_persists_even_if_webhook_fails(
    tmp_path: Path, monkeypatch
) -> None:
    monkeypatch.setenv("NEXTJS_BASE_URL", "http://nextjs.test")
    monkeypatch.setenv("KRILL_REVALIDATE_SECRET", "shh")
    transport = httpx.MockTransport(lambda r: httpx.Response(503))
    store = Store(tmp_path / "i.duckdb")
    try:
        async with httpx.AsyncClient(transport=transport) as cli:
            slug = await emit_incident(store, _payload(), client=cli)
        row = store.get_incident_auto(slug)
        assert row is not None
        assert row["revalidated_at"] is None  # webhook failed → not stamped
    finally:
        store.close()


@pytest.mark.asyncio
async def test_emit_incident_stamps_revalidated_at_on_success(
    tmp_path: Path, monkeypatch
) -> None:
    monkeypatch.setenv("NEXTJS_BASE_URL", "http://nextjs.test")
    monkeypatch.setenv("KRILL_REVALIDATE_SECRET", "shh")
    transport = httpx.MockTransport(lambda r: httpx.Response(200, json={"ok": 1}))
    store = Store(tmp_path / "i.duckdb")
    try:
        async with httpx.AsyncClient(transport=transport) as cli:
            slug = await emit_incident(store, _payload(), client=cli)
        row = store.get_incident_auto(slug)
        assert row is not None
        assert row["revalidated_at"] is not None
    finally:
        store.close()
