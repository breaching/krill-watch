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
    # Backup block is always present; ``None`` when no snapshot has run yet.
    assert "backup" in body
    assert body["backup"] is None or "last_backup_at" in body["backup"]


def test_health_surfaces_backup_status_when_present(
    client: TestClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """If `scripts/backup_duckdb.py` left a sentinel, /api/health surfaces it."""
    import json
    from datetime import UTC, datetime, timedelta

    from server.app import app

    store = app.state.store
    sentinel = store.db_path.parent / ".backup_status.json"
    ts = datetime.now(UTC) - timedelta(hours=2)
    sentinel.write_text(
        json.dumps(
            {
                "last_backup_at": ts.isoformat(),
                "bucket": "krill-backups",
                "key": "krill-watch/duckdb/2026-05-01_020000.tar.gz",
                "size_bytes": 1234567,
                "snapshots_kept": 14,
                "snapshots_pruned": 1,
            }
        ),
        encoding="utf-8",
    )
    try:
        r = client.get("/api/health")
        assert r.status_code == 200
        backup = r.json()["backup"]
        assert backup is not None
        assert backup["bucket"] == "krill-backups"
        assert backup["snapshots_kept"] == 14
        # `age_seconds` is derived server-side; ~2h with some test slack.
        assert backup["age_seconds"] is not None
        assert 7100 <= backup["age_seconds"] <= 7400
    finally:
        sentinel.unlink(missing_ok=True)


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
        assert "mission" in v


def test_vessels_includes_whaling_mission(client: TestClient) -> None:
    """Sibling missions (e.g. Kangei Maru / Hvalur) are exposed alongside krill."""
    r = client.get("/api/vessels")
    body = r.json()
    by_mission: dict[str, list[str]] = {}
    for v in body["vessels"]:
        by_mission.setdefault(v["mission"], []).append(v["name"])
    assert "krill" in by_mission, "Krill mission must be present"
    assert "whaling" in by_mission, "Whaling mission must be present (Kangei Maru / Hvalur)"
    assert "Kangei Maru" in by_mission["whaling"]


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


def test_sanctions_endpoint_responds_200_when_offline(client: TestClient) -> None:
    """Endpoint must always answer 200 — sanctions enrichment is additive.

    The TestClient runs without internet access (and respx is not active in
    this module), so the OpenSanctions HTTP call inside the handler will
    fail and the client returns an empty list. The endpoint must still
    respond with the contract shape and ``count: 0``.
    """
    r = client.get("/api/vessels/antarctic_endurance/sanctions")
    assert r.status_code == 200
    body = r.json()
    assert body["slug"] == "antarctic_endurance"
    assert body["provider"] == "OpenSanctions"
    assert body["provider_url"].startswith("https://www.opensanctions.org")
    assert "queried_at" in body
    assert isinstance(body["matches"], list)
    assert body["count"] == len(body["matches"])
    assert "min_score" in body


def test_sanctions_endpoint_404_for_unknown_vessel(client: TestClient) -> None:
    r = client.get("/api/vessels/does_not_exist/sanctions")
    assert r.status_code == 404


def test_operator_background_endpoint_responds_200_when_offline(
    client: TestClient,
) -> None:
    """The operator-background endpoint hits Wikidata + Wikipedia. The
    test environment has no internet, so the wiki client returns an
    empty payload — but the endpoint must still respond 200 with a
    well-shaped body."""
    r = client.get("/api/vessels/antarctic_endurance/operator-background")
    assert r.status_code == 200
    body = r.json()
    assert body["slug"] == "antarctic_endurance"
    assert body["provider"] == "Wikidata + Wikipedia"
    assert body["provider_url"].startswith("https://www.wikidata.org")
    assert "queried_at" in body
    assert "background" in body
    # offline-degradation: background is a dict (with nulls) or None,
    # never raises. The Vessel "Antarctic Endurance" has an operator.
    assert body["operator"]


def test_operator_background_endpoint_404_for_unknown_vessel(
    client: TestClient,
) -> None:
    r = client.get("/api/vessels/does_not_exist/operator-background")
    assert r.status_code == 404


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
    # Pagination block surfaces alongside the legacy fields so the web side
    # can advance through the log; ``has_more`` is False on a fresh test DB.
    assert body["limit"] == 10
    assert body["offset"] == 0
    assert isinstance(body["total"], int)
    assert isinstance(body["has_more"], bool)


def test_events_pagination(client: TestClient) -> None:
    """``limit`` + ``offset`` produce non-overlapping windows.

    We don't seed events in this fixture's DB, so the assertion is the
    weaker "behaves consistently when no events exist": ``total=0``,
    ``has_more=False`` regardless of offset.
    """
    r = client.get("/api/events?limit=5&offset=0")
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == body["count"]
    assert body["has_more"] is False

    r2 = client.get("/api/events?limit=5&offset=999")
    assert r2.status_code == 200
    body2 = r2.json()
    assert body2["events"] == []
    assert body2["offset"] == 999
    assert body2["has_more"] is False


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
    assert "/api/stream" in paths
    assert "/api/stats" in paths


def test_positions_in_zone_shape(client: TestClient) -> None:
    """in-zone endpoint returns the expected response shape."""
    r = client.get("/api/positions/in-zone?zone=convention_area&hours=168")
    assert r.status_code == 200
    body = r.json()
    assert "positions" in body
    assert isinstance(body["positions"], list)
    assert "count" in body
    assert body["exclude_fleet"] is False
    assert body["zone"] == "convention_area"


def test_positions_in_zone_exclude_fleet(client: TestClient) -> None:
    """exclude_fleet=true removes fleet MMSIs from results."""
    import os
    from datetime import UTC, datetime, timedelta

    from server.store import Store

    # Seed some fleet + ambient positions into the test DB
    store = Store(os.environ["KRILL_DB_PATH"])

    now = datetime.now(UTC)
    # Fleet MMSI (Antarctic Endurance)
    store.insert_position(mmsi="257400000", ts=now - timedelta(hours=1),
                          lat=-63.0, lon=-55.0, sog=3.0)
    # Ambient MMSI
    store.insert_position(mmsi="412201001", ts=now - timedelta(hours=1),
                          lat=-63.0, lon=-55.0, sog=8.0)
    store.close()

    r_all = client.get("/api/positions/in-zone?zone=convention_area&hours=24&exclude_fleet=false")
    r_excl = client.get("/api/positions/in-zone?zone=convention_area&hours=24&exclude_fleet=true")
    assert r_all.status_code == 200
    assert r_excl.status_code == 200

    all_mmsis = {p["mmsi"] for p in r_all.json()["positions"]}
    excl_mmsis = {p["mmsi"] for p in r_excl.json()["positions"]}

    # Ambient vessel present in both
    assert "412201001" in all_mmsis
    assert "412201001" in excl_mmsis
    # Fleet vessel excluded when flag is set
    assert "257400000" not in excl_mmsis
