"""End-to-end FastAPI smoke tests.

Run the app with workers disabled and a fresh DuckDB pointed at a tmp path —
that way the API responds against an empty cache and we can assert shape
without depending on previously-generated profiles.
"""
from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def client(tmp_path_factory) -> TestClient:
    db_path = tmp_path_factory.mktemp("krill") / "test.duckdb"
    os.environ["DISABLE_WORKERS"] = "1"
    os.environ["KRILL_DB_PATH"] = str(db_path)

    # Import after env vars are set so the lifespan reads them.
    from server.app import app

    with TestClient(app) as c:
        yield c


def test_health(client: TestClient) -> None:
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert "ts" in body
    assert body["version"]
    assert "schema_version" in body
    assert "gfw" in body and "cache" in body["gfw"]
    cache = body["gfw"]["cache"]
    assert "cache_only_mode" in cache
    assert "ceiling_seconds" in cache
    assert "ais_stream" in body


def test_zones_returns_geojson(client: TestClient) -> None:
    r = client.get("/api/zones")
    assert r.status_code == 200
    body = r.json()
    assert body["type"] == "FeatureCollection"
    cats = {f["properties"].get("category") for f in body["features"]}
    assert "mpa" in cats
    assert "fishery_subarea" in cats


def test_vessels_lists_full_fleet(client: TestClient) -> None:
    r = client.get("/api/vessels")
    assert r.status_code == 200
    body = r.json()
    assert body["count"] >= 14  # 14 licensed vessels + at least Bandero
    slugs = {v["slug"] for v in body["vessels"]}
    assert "antarctic_endurance" in slugs
    # Each entry has the merged shape we expect.
    for v in body["vessels"]:
        assert "name" in v and "slug" in v
        assert "severity" in v
        assert "current_zones" in v


def test_vessel_detail_has_summary_and_events(client: TestClient) -> None:
    r = client.get("/api/vessels/antarctic_endurance")
    assert r.status_code == 200
    body = r.json()
    assert body["summary"]["name"] == "Antarctic Endurance"
    assert "events" in body  # may be empty on a fresh DB
    assert isinstance(body["events"], list)


def test_vessel_detail_404(client: TestClient) -> None:
    r = client.get("/api/vessels/does_not_exist")
    assert r.status_code == 404


def test_track_range_mode(client: TestClient) -> None:
    """Track endpoint accepts since/until in addition to hours."""
    r = client.get(
        "/api/vessels/antarctic_endurance/track"
        "?since=2026-04-21T00:00:00Z&until=2026-04-27T00:00:00Z"
    )
    assert r.status_code == 200
    body = r.json()
    for key in ("slug", "since", "until", "points", "decimated", "raw_count"):
        assert key in body
    assert body["since"].startswith("2026-04-21")
    assert body["until"].startswith("2026-04-27")
    # Range over 90 days should be rejected.
    r2 = client.get(
        "/api/vessels/antarctic_endurance/track"
        "?since=2025-01-01T00:00:00Z&until=2026-04-27T00:00:00Z"
    )
    assert r2.status_code == 422


def test_track_invalid_since(client: TestClient) -> None:
    r = client.get("/api/vessels/antarctic_endurance/track?since=garbage")
    assert r.status_code == 422


def test_timeline_endpoint_shape(client: TestClient) -> None:
    """Timeline endpoint returns positions + events + meta in one envelope."""
    r = client.get(
        "/api/vessels/antarctic_endurance/timeline"
        "?since=2026-04-21T00:00:00Z&until=2026-04-27T00:00:00Z"
    )
    assert r.status_code == 200
    body = r.json()
    for key in (
        "slug",
        "vessel_name",
        "mmsi",
        "imo",
        "flag",
        "since",
        "until",
        "positions",
        "events",
        "decimated",
        "raw_count",
        "generated_at",
    ):
        assert key in body, f"missing key {key}"
    assert body["slug"] == "antarctic_endurance"
    assert isinstance(body["positions"], list)
    assert isinstance(body["events"], list)


def test_timeline_404(client: TestClient) -> None:
    r = client.get("/api/vessels/no_such_vessel/timeline?hours=24")
    assert r.status_code == 404


def test_track_returns_points_array(client: TestClient) -> None:
    r = client.get("/api/vessels/antarctic_endurance/track?hours=24")
    assert r.status_code == 200
    body = r.json()
    assert body["slug"] == "antarctic_endurance"
    assert isinstance(body["points"], list)


def test_positions_live(client: TestClient) -> None:
    r = client.get("/api/positions/live")
    assert r.status_code == 200
    body = r.json()
    assert "positions" in body
    assert isinstance(body["positions"], list)


def test_stats_shape(client: TestClient) -> None:
    r = client.get("/api/stats")
    assert r.status_code == 200
    body = r.json()
    for key in ("fleet_size", "by_severity", "in_mpa", "in_penguin_buffer", "generated_at"):
        assert key in body, f"missing key {key}"
    assert body["fleet_size"] >= 14


def test_transhipments_endpoint_shape(client: TestClient) -> None:
    """Endpoint exposes the transhipment detector with a stable response schema."""
    r = client.get("/api/transhipments?days=7")
    assert r.status_code == 200
    body = r.json()
    for key in (
        "since",
        "until",
        "days",
        "filters",
        "summary",
        "encounters",
        "thresholds",
        "generated_at",
    ):
        assert key in body, f"missing key {key}"
    assert body["days"] == 7
    assert isinstance(body["encounters"], list)
    assert body["thresholds"] == {"flagged": 0.5, "critical": 0.75}
    assert body["summary"]["calibration_version"] == "v0.4.2"
    # Filter validation: invalid tier returns 422 from FastAPI's pattern check.
    assert client.get("/api/transhipments?tier=BANANA").status_code == 422
    # Valid filter passes (results may be empty but the schema is the same).
    r2 = client.get("/api/transhipments?days=14&tier=CRITICAL&subarea=48.1")
    assert r2.status_code == 200
    body2 = r2.json()
    assert body2["filters"] == {"tier": "CRITICAL", "subarea": "48.1"}


def test_events_endpoint(client: TestClient) -> None:
    r = client.get("/api/events?limit=10")
    assert r.status_code == 200
    body = r.json()
    assert "events" in body
    assert isinstance(body["count"], int)


def test_index_html_serves(client: TestClient) -> None:
    r = client.get("/")
    assert r.status_code == 200
    assert "krill-watch" in r.text
    assert 'id="map"' in r.text


def test_static_files(client: TestClient) -> None:
    for path in ("/style.css", "/app.js"):
        r = client.get(path)
        assert r.status_code == 200, path
        assert len(r.text) > 100


def test_stream_route_is_registered() -> None:
    """The SSE endpoint must be in the OpenAPI route table.

    We don't run a TestClient against ``/api/stream`` — Starlette's TestClient
    uses anyio.from_thread.BlockingPortal under the hood, which deadlocks on
    indefinite SSE responses (the loop never returns from receiving headers
    until the body is closed). The endpoint is exercised in-band via
    ``curl -sN /api/stream`` instead.
    """
    from server.app import app  # imported here so module env vars are stable
    paths = {r.path for r in app.routes if hasattr(r, "path")}
    assert "/api/stream" in paths
    assert "/api/stats" in paths
