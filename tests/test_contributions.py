"""Tests for the public contribution form pipeline (P3-T05)."""
from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path

import httpx
import pytest

from server.services.contributions_store import (
    ContributionError,
    ContributionInput,
    PhotoBlob,
    submit_contribution,
)
from server.store import Store


def _payload(**overrides) -> ContributionInput:
    base = dict(
        category="vessel-sighting",
        description="x" * 60,
        contact_email="alice@example.org",
        contact_name="Alice",
        vessel_name="Antarctic Endurance",
        vessel_imo="9806079",
        observed_at=datetime(2026, 4, 28, 14, 0, tzinfo=UTC),
        observed_lat=-53.96,
        observed_lon=-36.72,
    )
    base.update(overrides)
    return ContributionInput(**base)


@pytest.mark.asyncio
async def test_round_trip_persists_and_returns_id(tmp_path: Path) -> None:
    store = Store(tmp_path / "c.duckdb")
    try:
        result = await submit_contribution(
            store,
            _payload(),
            storage_root=tmp_path / "blobs",
        )
        assert "id" in result
        assert result["status"] == "received"
        # short_id is the prefix of the UUID
        assert result["id"].startswith(result["short_id"])
        row = store.get_contribution(result["id"])
        assert row is not None
        assert row["vessel_name"] == "Antarctic Endurance"
        assert row["category"] == "vessel-sighting"
        assert row["status"] == "pending"
    finally:
        store.close()


@pytest.mark.asyncio
async def test_rejects_short_description(tmp_path: Path) -> None:
    store = Store(tmp_path / "c.duckdb")
    try:
        with pytest.raises(ContributionError, match="50 characters"):
            await submit_contribution(
                store,
                _payload(description="too short"),
                storage_root=tmp_path / "blobs",
            )
    finally:
        store.close()


@pytest.mark.asyncio
async def test_rejects_invalid_category(tmp_path: Path) -> None:
    store = Store(tmp_path / "c.duckdb")
    try:
        with pytest.raises(ContributionError, match="unknown category"):
            await submit_contribution(
                store,
                _payload(category="bogus"),
                storage_root=tmp_path / "blobs",
            )
    finally:
        store.close()


@pytest.mark.asyncio
async def test_rejects_invalid_email(tmp_path: Path) -> None:
    store = Store(tmp_path / "c.duckdb")
    try:
        with pytest.raises(ContributionError, match="contact_email"):
            await submit_contribution(
                store,
                _payload(contact_email="not-an-email"),
                storage_root=tmp_path / "blobs",
            )
    finally:
        store.close()


@pytest.mark.asyncio
async def test_photo_persisted_and_path_stored(tmp_path: Path) -> None:
    store = Store(tmp_path / "c.duckdb")
    try:
        photo = PhotoBlob(
            filename="boat photo!.jpg",
            content_type="image/jpeg",
            data=b"\xff\xd8\xff\xe0fake-jpeg",
        )
        result = await submit_contribution(
            store,
            _payload(photo=photo),
            storage_root=tmp_path / "blobs",
        )
        row = store.get_contribution(result["id"])
        assert row is not None
        assert row["photo_path"] is not None
        path = Path(row["photo_path"])
        assert path.exists()
        assert path.read_bytes().startswith(b"\xff\xd8\xff")
        # Filename slugified — no spaces / punctuation
        assert " " not in path.name
        assert path.name.endswith(".jpg")
    finally:
        store.close()


@pytest.mark.asyncio
async def test_oversize_photo_rejected(tmp_path: Path) -> None:
    store = Store(tmp_path / "c.duckdb")
    try:
        big = b"\x00" * (5 * 1024 * 1024 + 1)
        with pytest.raises(ContributionError, match="too large"):
            await submit_contribution(
                store,
                _payload(
                    photo=PhotoBlob(
                        filename="big.jpg",
                        content_type="image/jpeg",
                        data=big,
                    )
                ),
                storage_root=tmp_path / "blobs",
            )
    finally:
        store.close()


@pytest.mark.asyncio
async def test_unsupported_mime_rejected(tmp_path: Path) -> None:
    store = Store(tmp_path / "c.duckdb")
    try:
        with pytest.raises(ContributionError, match="unsupported photo mime"):
            await submit_contribution(
                store,
                _payload(
                    photo=PhotoBlob(
                        filename="evil.exe",
                        content_type="application/x-msdownload",
                        data=b"MZ",
                    )
                ),
                storage_root=tmp_path / "blobs",
            )
    finally:
        store.close()


@pytest.mark.asyncio
async def test_admin_webhook_called_when_configured(
    tmp_path: Path, monkeypatch
) -> None:
    monkeypatch.setenv("KRILL_ADMIN_DISCORD_WEBHOOK", "https://discord.test/webhook")
    captured: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["body"] = request.content.decode()
        return httpx.Response(204)

    transport = httpx.MockTransport(handler)
    store = Store(tmp_path / "c.duckdb")
    try:
        async with httpx.AsyncClient(transport=transport) as cli:
            result = await submit_contribution(
                store,
                _payload(),
                storage_root=tmp_path / "blobs",
                client=cli,
            )
        assert captured["url"] == "https://discord.test/webhook"
        body = captured["body"]
        # Webhook MUST NOT leak the email or contact name
        assert "alice@example.org" not in body
        assert "Alice" not in body
        # …but should mention the vessel & a short ref
        assert "Antarctic Endurance" in body
        assert result["short_id"] in body
    finally:
        store.close()


@pytest.mark.asyncio
async def test_admin_webhook_skipped_when_unset(
    tmp_path: Path, monkeypatch
) -> None:
    monkeypatch.delenv("KRILL_ADMIN_DISCORD_WEBHOOK", raising=False)
    store = Store(tmp_path / "c.duckdb")
    try:
        result = await submit_contribution(
            store,
            _payload(),
            storage_root=tmp_path / "blobs",
        )
        # Submission still succeeds even with no webhook configured.
        assert result["status"] == "received"
    finally:
        store.close()


def test_list_contributions_filters_by_status(tmp_path: Path) -> None:
    store = Store(tmp_path / "c.duckdb")
    try:
        store.insert_contribution(
            contribution_id="11111111-1111-1111-1111-111111111111",
            category="other",
            description="x" * 60,
        )
        store.insert_contribution(
            contribution_id="22222222-2222-2222-2222-222222222222",
            category="vessel-sighting",
            description="y" * 60,
        )
        rows = store.list_contributions(status="pending")
        assert len(rows) == 2
        rows = store.list_contributions(status="published")
        assert rows == []
    finally:
        store.close()
