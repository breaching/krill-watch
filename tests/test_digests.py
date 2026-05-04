"""Tests for the digest exposure routes (P3-T06)."""
from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client_with_digests(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """Spawn the FastAPI app with a temporary CWD so we can stage
    output/transhipments_*.html fixtures without touching the real tree."""
    monkeypatch.chdir(tmp_path)
    out = tmp_path / "output"
    out.mkdir()
    (out / "transhipments_2026-W17.html").write_text(
        "<h1>Week 17 digest</h1><p>Vessels of interest: Antarctic Endurance.</p>",
        encoding="utf-8",
    )
    (out / "transhipments_2026-W16.html").write_text(
        "<h1>Week 16 digest</h1><p>Two events.</p>",
        encoding="utf-8",
    )
    # Decoy files we expect the regex to skip.
    (out / "krill_fleet.geojson").write_text("{}", encoding="utf-8")
    (out / "transhipments_invalid.html").write_text("nope", encoding="utf-8")

    monkeypatch.setenv("KRILL_DB_PATH", str(tmp_path / "test.duckdb"))
    monkeypatch.setenv("DISABLE_WORKERS", "1")
    # Re-import the app fresh so the constants pick up the new CWD-based
    # output dir resolution.
    import importlib

    import server.app as app_mod

    importlib.reload(app_mod)
    return TestClient(app_mod.app)


def test_lists_digests_newest_first(client_with_digests: TestClient) -> None:
    r = client_with_digests.get("/api/digests")
    assert r.status_code == 200
    data = r.json()
    assert data["count"] == 2
    weeks = [d["isoweek"] for d in data["digests"]]
    assert weeks == ["2026-W17", "2026-W16"]
    assert data["digests"][0]["filename"] == "transhipments_2026-W17.html"
    assert data["digests"][0]["size"] > 0
    assert data["digests"][0]["generated_at"]


def test_get_digest_returns_html(client_with_digests: TestClient) -> None:
    r = client_with_digests.get("/api/digests/2026-W17")
    assert r.status_code == 200
    body = r.json()
    assert body["isoweek"] == "2026-W17"
    assert "Antarctic Endurance" in body["html"]
    assert body["size"] > 0


def test_get_digest_404_for_missing_week(client_with_digests: TestClient) -> None:
    r = client_with_digests.get("/api/digests/2099-W01")
    assert r.status_code == 404


def test_get_digest_400_for_malformed_isoweek(client_with_digests: TestClient) -> None:
    r = client_with_digests.get("/api/digests/notaweek")
    assert r.status_code == 400


def test_path_traversal_isoweek_rejected(client_with_digests: TestClient) -> None:
    # Anything that doesn't match YYYY-Www returns 400 before we touch
    # the filesystem — closes off path traversal via crafted ISO weeks.
    r = client_with_digests.get("/api/digests/..%2F..%2Fetc%2Fpasswd")
    assert r.status_code in (400, 404)
