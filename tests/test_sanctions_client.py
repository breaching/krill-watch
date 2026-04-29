"""Tests for src.sanctions_client (OpenSanctions integration).

The OpenSanctions /match/default endpoint is mocked with respx so the test
suite stays offline. The contract we care about:

* an IMO match above the score threshold becomes a SanctionsMatch
* the response is cached on disk and reused on the next call
* network failures are swallowed (empty list) and negative-cached so we
  don't hammer the endpoint during an outage
* results convert cleanly to the legacy WatchlistHit shape
"""
from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest
import respx

from src.sanctions_client import (
    DEFAULT_MIN_SCORE,
    OpenSanctionsClient,
    SanctionsMatch,
    _cache_key,
)


# ---------- Fixtures --------------------------------------------------------


def _ofac_response(*, score: float = 0.95, imo: str = "9806079") -> dict:
    """Shape the OpenSanctions /match/default response we expect for a hit."""
    return {
        "responses": {
            "q": {
                "results": [
                    {
                        "id": "NK-fake-vessel-id-001",
                        "caption": "PINGTAN MARINE — IUU FISHING DESIGNATION",
                        "schema": "Vessel",
                        "score": score,
                        "topics": ["sanction", "sanction.linked"],
                        "datasets": ["us_ofac_sdn", "ccamlr_iuu"],
                        "properties": {
                            "imoNumber": [imo],
                            "name": ["Test Vessel"],
                            "flag": ["CN"],
                        },
                    }
                ]
            }
        }
    }


def _empty_response() -> dict:
    return {"responses": {"q": {"results": []}}}


@pytest.fixture()
def client(tmp_path: Path) -> OpenSanctionsClient:
    """Client with isolated cache + dummy base URL so respx can route it."""
    return OpenSanctionsClient(
        base_url="https://test-opensanctions.local",
        cache_dir=tmp_path / "sanctions",
        ttl_seconds=3600,
        timeout_seconds=2.0,
    )


# ---------- Match path ------------------------------------------------------


@respx.mock
def test_match_vessel_returns_high_score_hit(client: OpenSanctionsClient) -> None:
    respx.post("https://test-opensanctions.local/match/default").mock(
        return_value=httpx.Response(200, json=_ofac_response(score=0.95))
    )

    matches = client.match_vessel_sync(imo="9806079", name="Antarctic Endurance")

    assert len(matches) == 1
    m = matches[0]
    assert isinstance(m, SanctionsMatch)
    assert m.entity_id == "NK-fake-vessel-id-001"
    assert m.score == pytest.approx(0.95)
    assert "us_ofac_sdn" in m.datasets
    # Matched on IMO since the response echoes it back in properties.
    assert m.matched_field == "imoNumber"
    assert m.matched_value == "9806079"


@respx.mock
def test_low_score_results_are_filtered(client: OpenSanctionsClient) -> None:
    # The default min_score is 0.85 — return a hit just below it.
    low = DEFAULT_MIN_SCORE - 0.10
    respx.post("https://test-opensanctions.local/match/default").mock(
        return_value=httpx.Response(200, json=_ofac_response(score=low))
    )

    matches = client.match_vessel_sync(imo="9806079", name="Antarctic Endurance")
    assert matches == []


@respx.mock
def test_empty_response_returns_empty_list(client: OpenSanctionsClient) -> None:
    respx.post("https://test-opensanctions.local/match/default").mock(
        return_value=httpx.Response(200, json=_empty_response())
    )
    assert client.match_vessel_sync(imo="9180478", name="Antarctic Sea") == []


# ---------- Cache behaviour -------------------------------------------------


@respx.mock
def test_second_call_hits_disk_cache(client: OpenSanctionsClient) -> None:
    route = respx.post("https://test-opensanctions.local/match/default").mock(
        return_value=httpx.Response(200, json=_ofac_response(score=0.95))
    )

    first = client.match_vessel_sync(imo="9806079", name="Antarctic Endurance")
    second = client.match_vessel_sync(imo="9806079", name="Antarctic Endurance")

    assert first == second
    # The first call hits the network; the second call must NOT.
    assert route.call_count == 1


def test_cache_key_uses_imo_when_present(tmp_path: Path) -> None:
    assert _cache_key("9806079", "anything") == "imo_9806079"


def test_cache_key_falls_back_to_name_hash(tmp_path: Path) -> None:
    key = _cache_key(None, "Antarctic Endurance")
    assert key.startswith("name_")
    assert len(key) > len("name_")


# ---------- Degraded modes --------------------------------------------------


@respx.mock
def test_network_error_returns_empty_and_negative_caches(
    client: OpenSanctionsClient, tmp_path: Path
) -> None:
    route = respx.post("https://test-opensanctions.local/match/default").mock(
        side_effect=httpx.ConnectError("boom")
    )

    matches = client.match_vessel_sync(imo="9806079", name="Antarctic Endurance")
    assert matches == []
    assert route.call_count == 1

    # A second call should NOT hit the network — the negative result was
    # cached, protecting the upstream from a thundering-herd retry storm.
    matches2 = client.match_vessel_sync(imo="9806079", name="Antarctic Endurance")
    assert matches2 == []
    assert route.call_count == 1


@respx.mock
def test_5xx_response_returns_empty_and_does_not_raise(
    client: OpenSanctionsClient,
) -> None:
    respx.post("https://test-opensanctions.local/match/default").mock(
        return_value=httpx.Response(500, text="upstream down")
    )
    assert client.match_vessel_sync(imo="9806079", name="Antarctic Endurance") == []


def test_empty_inputs_short_circuit_without_network(
    client: OpenSanctionsClient,
) -> None:
    # No mock declared — if the client tried to hit the network the test
    # would error out with respx complaining.
    assert client.match_vessel_sync(imo=None, name=None) == []
    assert client.match_vessel_sync(imo="", name="") == []


# ---------- WatchlistHit adapter --------------------------------------------


def test_to_watchlist_hit_picks_authoritative_dataset() -> None:
    m = SanctionsMatch(
        entity_id="NK-1",
        caption="Acme Reefer",
        schema="Vessel",
        score=0.92,
        topics=("sanction",),
        datasets=("ccamlr_iuu", "us_ofac_sdn"),
        matched_field="imoNumber",
        matched_value="9806079",
        source_url="https://www.opensanctions.org/entities/NK-1/",
    )
    hit = m.to_watchlist_hit()
    # OFAC SDN beats CCAMLR-IUU in the priority order.
    assert hit.list_name == "US-OFAC-SDN"
    assert hit.severity == "CRITICAL"
    assert hit.matched_field == "imoNumber"
    assert hit.matched_value == "9806079"
    assert "0.92" in hit.reason


# ---------- Async path ------------------------------------------------------


@pytest.mark.asyncio
@respx.mock
async def test_async_match_uses_same_cache_as_sync(
    client: OpenSanctionsClient,
) -> None:
    route = respx.post("https://test-opensanctions.local/match/default").mock(
        return_value=httpx.Response(200, json=_ofac_response(score=0.95))
    )

    sync_matches = client.match_vessel_sync(imo="9806079", name="Antarctic Endurance")
    async_matches = await client.match_vessel_async(
        imo="9806079", name="Antarctic Endurance"
    )

    assert len(sync_matches) == 1
    assert len(async_matches) == 1
    # The async call hit the cache the sync call wrote — no second network call.
    assert route.call_count == 1


# ---------- Cache file shape ------------------------------------------------


@respx.mock
def test_cache_file_is_human_readable_json(
    client: OpenSanctionsClient, tmp_path: Path
) -> None:
    respx.post("https://test-opensanctions.local/match/default").mock(
        return_value=httpx.Response(200, json=_ofac_response(score=0.95))
    )
    client.match_vessel_sync(imo="9806079", name="Antarctic Endurance")

    cache_dir = tmp_path / "sanctions"
    files = list(cache_dir.glob("*.json"))
    assert len(files) == 1
    payload = json.loads(files[0].read_text(encoding="utf-8"))
    assert isinstance(payload, list)
    assert payload[0]["entity_id"] == "NK-fake-vessel-id-001"
    assert payload[0]["score"] == pytest.approx(0.95)
