"""Tests for src.wiki_client (Wikidata + Wikipedia background lookup).

Mocks the Wikimedia HTTP endpoints with respx so the suite stays
offline. The contract: a 3-step pipeline (search → entity → wiki summary)
that resolves an operator label into structured + textual context.
"""
from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest
import respx

from src.wiki_client import (
    OperatorBackground,
    WikiClient,
    _cache_key,
    _format_inception,
    _pick_top_search_result,
)

# ---------- Shared payloads -------------------------------------------------


SEARCH_HIT = {
    "search": [
        {
            "id": "Q1234567",
            "label": "Aker BioMarine",
            "description": "Norwegian biotechnology company specialising in krill",
        }
    ]
}

SEARCH_DISAMBIGUATION_FIRST = {
    "search": [
        {"id": "Q9999", "label": "Aker", "description": "disambiguation page"},
        {
            "id": "Q1234567",
            "label": "Aker BioMarine",
            "description": "Norwegian fishing company",
        },
    ]
}

ENTITY = {
    "entities": {
        "Q1234567": {
            "labels": {"en": {"language": "en", "value": "Aker BioMarine"}},
            "descriptions": {
                "en": {"language": "en", "value": "Norwegian krill harvesting and biotech company"}
            },
            "claims": {
                "P17": [
                    {
                        "rank": "normal",
                        "mainsnak": {
                            "snaktype": "value",
                            "datavalue": {"value": {"id": "Q20"}, "type": "wikibase-entityid"},
                        },
                    }
                ],
                "P159": [
                    {
                        "rank": "normal",
                        "mainsnak": {
                            "snaktype": "value",
                            "datavalue": {"value": {"id": "Q585"}, "type": "wikibase-entityid"},
                        },
                    }
                ],
                "P571": [
                    {
                        "rank": "normal",
                        "mainsnak": {
                            "snaktype": "value",
                            "datavalue": {
                                "value": {
                                    "time": "+2006-01-01T00:00:00Z",
                                    "precision": 9,
                                },
                                "type": "time",
                            },
                        },
                    }
                ],
                "P749": [
                    {
                        "rank": "normal",
                        "mainsnak": {
                            "snaktype": "value",
                            "datavalue": {"value": {"id": "Q12345"}, "type": "wikibase-entityid"},
                        },
                    }
                ],
                "P856": [
                    {
                        "rank": "normal",
                        "mainsnak": {
                            "snaktype": "value",
                            "datavalue": {"value": "https://www.akerbiomarine.com/", "type": "string"},
                        },
                    }
                ],
                "P249": [
                    {
                        "rank": "normal",
                        "mainsnak": {
                            "snaktype": "value",
                            "datavalue": {"value": "AKBM", "type": "string"},
                        },
                    }
                ],
            },
            "sitelinks": {
                "enwiki": {"site": "enwiki", "title": "Aker BioMarine"},
            },
        }
    }
}

# Three label-only entities for country / HQ / parent_org / industry resolution.
LABEL_ENTITY_NORWAY = {
    "entities": {"Q20": {"labels": {"en": {"value": "Norway"}}}}
}
LABEL_ENTITY_OSLO = {
    "entities": {"Q585": {"labels": {"en": {"value": "Oslo"}}}}
}
LABEL_ENTITY_PARENT = {
    "entities": {"Q12345": {"labels": {"en": {"value": "Aker ASA"}}}}
}

WIKIPEDIA_SUMMARY = {
    "title": "Aker BioMarine",
    "extract": "Aker BioMarine is a Norwegian biotechnology and fishing company...",
    "thumbnail": {
        "source": "https://upload.wikimedia.org/wikipedia/commons/thumb/x/y/Aker_logo.png"
    },
}


# ---------- Fixtures --------------------------------------------------------


@pytest.fixture()
def client(tmp_path: Path) -> WikiClient:
    return WikiClient(
        cache_dir=tmp_path / "wiki",
        ttl_seconds=3600,
        timeout_seconds=2.0,
    )


# ---------- Pure helpers ----------------------------------------------------


def test_cache_key_is_stable_for_same_query() -> None:
    assert _cache_key("Aker BioMarine") == _cache_key("aker biomarine ")


def test_cache_key_differs_for_different_query() -> None:
    assert _cache_key("Aker BioMarine") != _cache_key("Pingtan Marine")


def test_format_inception_year_precision() -> None:
    value = {"time": "+2006-01-01T00:00:00Z", "precision": 9}
    assert _format_inception(value) == "2006"


def test_format_inception_day_precision() -> None:
    value = {"time": "+2006-03-15T00:00:00Z", "precision": 11}
    assert _format_inception(value) == "2006-03-15"


def test_format_inception_handles_garbage() -> None:
    assert _format_inception(None) is None
    assert _format_inception({"time": "garbage"}) == "garbage"


def test_pick_top_search_result_skips_disambiguation() -> None:
    qid = _pick_top_search_result(SEARCH_DISAMBIGUATION_FIRST)
    assert qid == "Q1234567"


def test_pick_top_search_result_returns_none_for_empty() -> None:
    assert _pick_top_search_result({"search": []}) is None
    assert _pick_top_search_result({}) is None


# ---------- End-to-end resolve ---------------------------------------------


@respx.mock
def test_resolve_sync_full_pipeline(client: WikiClient) -> None:
    respx.get("https://www.wikidata.org/w/api.php").mock(
        return_value=httpx.Response(200, json=SEARCH_HIT)
    )
    # Entity data + 3 label resolutions
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q1234567.json").mock(
        return_value=httpx.Response(200, json=ENTITY)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q20.json").mock(
        return_value=httpx.Response(200, json=LABEL_ENTITY_NORWAY)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q585.json").mock(
        return_value=httpx.Response(200, json=LABEL_ENTITY_OSLO)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q12345.json").mock(
        return_value=httpx.Response(200, json=LABEL_ENTITY_PARENT)
    )
    respx.get(
        "https://en.wikipedia.org/api/rest_v1/page/summary/Aker_BioMarine"
    ).mock(return_value=httpx.Response(200, json=WIKIPEDIA_SUMMARY))

    bg = client.resolve_sync("Aker BioMarine")
    assert isinstance(bg, OperatorBackground)
    assert bg.wikidata_id == "Q1234567"
    assert bg.label == "Aker BioMarine"
    assert "Norwegian" in (bg.description or "")
    assert bg.country == "Norway"
    assert bg.headquarters == "Oslo"
    assert bg.parent_organisation == "Aker ASA"
    assert bg.founded == "2006"
    assert bg.website == "https://www.akerbiomarine.com/"
    assert bg.ticker == "AKBM"
    assert bg.wikipedia_title == "Aker BioMarine"
    assert (bg.wikipedia_url or "").startswith("https://en.wikipedia.org/wiki/")
    assert "Norwegian" in (bg.wikipedia_extract or "")
    assert (bg.wikipedia_thumbnail or "").startswith("https://upload.wikimedia.org/")


@respx.mock
def test_resolve_sync_no_search_hit_returns_empty_payload(client: WikiClient) -> None:
    respx.get("https://www.wikidata.org/w/api.php").mock(
        return_value=httpx.Response(200, json={"search": []})
    )
    bg = client.resolve_sync("Operator That Definitely Does Not Exist")
    assert bg is not None  # cached even on miss
    assert bg.wikidata_id is None
    assert bg.label is None
    assert bg.wikipedia_extract is None


@respx.mock
def test_resolve_sync_uses_disk_cache_on_second_call(client: WikiClient) -> None:
    search_route = respx.get("https://www.wikidata.org/w/api.php").mock(
        return_value=httpx.Response(200, json=SEARCH_HIT)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q1234567.json").mock(
        return_value=httpx.Response(200, json=ENTITY)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q20.json").mock(
        return_value=httpx.Response(200, json=LABEL_ENTITY_NORWAY)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q585.json").mock(
        return_value=httpx.Response(200, json=LABEL_ENTITY_OSLO)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q12345.json").mock(
        return_value=httpx.Response(200, json=LABEL_ENTITY_PARENT)
    )
    respx.get(
        "https://en.wikipedia.org/api/rest_v1/page/summary/Aker_BioMarine"
    ).mock(return_value=httpx.Response(200, json=WIKIPEDIA_SUMMARY))

    first = client.resolve_sync("Aker BioMarine")
    second = client.resolve_sync("Aker BioMarine")

    assert first is not None and second is not None
    assert first.wikidata_id == second.wikidata_id == "Q1234567"
    # Only ONE search request — cache hit on the second call.
    assert search_route.call_count == 1


@respx.mock
def test_resolve_sync_network_error_caches_empty_payload(
    client: WikiClient, tmp_path: Path
) -> None:
    respx.get("https://www.wikidata.org/w/api.php").mock(
        side_effect=httpx.ConnectError("boom")
    )
    bg = client.resolve_sync("Aker BioMarine")
    assert bg is not None and bg.wikidata_id is None
    cache_files = list((tmp_path / "wiki").glob("*.json"))
    assert len(cache_files) == 1
    payload = json.loads(cache_files[0].read_text(encoding="utf-8"))
    assert payload["wikidata_id"] is None


def test_resolve_sync_empty_query_returns_none(client: WikiClient) -> None:
    assert client.resolve_sync("") is None
    assert client.resolve_sync("   ") is None


@pytest.mark.asyncio
@respx.mock
async def test_resolve_async_uses_same_cache_as_sync(client: WikiClient) -> None:
    search_route = respx.get("https://www.wikidata.org/w/api.php").mock(
        return_value=httpx.Response(200, json=SEARCH_HIT)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q1234567.json").mock(
        return_value=httpx.Response(200, json=ENTITY)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q20.json").mock(
        return_value=httpx.Response(200, json=LABEL_ENTITY_NORWAY)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q585.json").mock(
        return_value=httpx.Response(200, json=LABEL_ENTITY_OSLO)
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q12345.json").mock(
        return_value=httpx.Response(200, json=LABEL_ENTITY_PARENT)
    )
    respx.get(
        "https://en.wikipedia.org/api/rest_v1/page/summary/Aker_BioMarine"
    ).mock(return_value=httpx.Response(200, json=WIKIPEDIA_SUMMARY))

    sync_bg = client.resolve_sync("Aker BioMarine")
    async_bg = await client.resolve_async("Aker BioMarine")

    assert sync_bg is not None and async_bg is not None
    assert sync_bg.wikidata_id == async_bg.wikidata_id
    assert search_route.call_count == 1


@respx.mock
def test_wikipedia_summary_404_does_not_break_pipeline(client: WikiClient) -> None:
    """Wikidata entity exists but no English Wikipedia article — accept that."""
    respx.get("https://www.wikidata.org/w/api.php").mock(
        return_value=httpx.Response(200, json=SEARCH_HIT)
    )
    entity_no_wiki = {
        "entities": {
            "Q1234567": {
                "labels": {"en": {"value": "Aker BioMarine"}},
                "descriptions": {"en": {"value": "Norwegian fishing company"}},
                "claims": {},
                "sitelinks": {},
            }
        }
    }
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q1234567.json").mock(
        return_value=httpx.Response(200, json=entity_no_wiki)
    )

    bg = client.resolve_sync("Aker BioMarine")
    assert bg is not None
    assert bg.wikidata_id == "Q1234567"
    assert bg.label == "Aker BioMarine"
    assert bg.wikipedia_title is None
    assert bg.wikipedia_extract is None


# ---------- Wikipedia title with spaces ------------------------------------


@respx.mock
def test_wikipedia_url_encodes_spaces_as_underscores(client: WikiClient) -> None:
    entity = {
        "entities": {
            "Q22": {
                "labels": {"en": {"value": "Pingtan Marine Enterprise"}},
                "descriptions": {"en": {"value": "Chinese ocean fishing company"}},
                "claims": {},
                "sitelinks": {
                    "enwiki": {"site": "enwiki", "title": "Pingtan Marine Enterprise"}
                },
            }
        }
    }
    respx.get("https://www.wikidata.org/w/api.php").mock(
        return_value=httpx.Response(
            200,
            json={
                "search": [
                    {
                        "id": "Q22",
                        "label": "Pingtan Marine Enterprise",
                        "description": "Chinese ocean fishing company",
                    }
                ]
            },
        )
    )
    respx.get("https://www.wikidata.org/wiki/Special:EntityData/Q22.json").mock(
        return_value=httpx.Response(200, json=entity)
    )
    respx.get(
        "https://en.wikipedia.org/api/rest_v1/page/summary/Pingtan_Marine_Enterprise"
    ).mock(
        return_value=httpx.Response(
            200,
            json={"title": "Pingtan Marine Enterprise", "extract": "..."},
        )
    )

    bg = client.resolve_sync("Pingtan Marine Enterprise")
    assert bg is not None
    assert bg.wikipedia_url == "https://en.wikipedia.org/wiki/Pingtan_Marine_Enterprise"
