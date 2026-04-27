"""Tests for the CCAMLR closures loader.

These pin two contracts:
1. Every closure must cite at least one ``http(s)`` source URL — closures
   that nobody can verify do not belong on a campaign-facing dashboard.
2. ``is_active_on`` correctly classifies a closure as active vs. expired
   based on the (start_date, end_date, status) triple.
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest
from pydantic import ValidationError

from src.ccamlr_scraper import (
    CcamlrClosure,
    _parse_news_index,
    fetch_live,
    load_closures,
)

REAL = Path(__file__).resolve().parent.parent / "config/ccamlr_closures.json"


def test_real_closures_file_loads_and_validates() -> None:
    out = load_closures(REAL)
    assert out.closures, "expected at least one curated closure"
    for c in out.closures:
        assert c.source_urls, f"closure {c.id} has no source URLs"
        assert all(u.startswith(("http://", "https://")) for u in c.source_urls)


def test_load_returns_empty_for_missing_file(tmp_path: Path) -> None:
    out = load_closures(tmp_path / "does_not_exist.json")
    assert out.closures == []
    assert out.metadata.source == "empty"


def test_closure_without_source_url_rejected() -> None:
    with pytest.raises(ValidationError):
        CcamlrClosure(
            id="x",
            title="t",
            subarea="48.1",
            type="trigger_closure",
            start_date="2025-01-01",
            status="ACTIVE",
            summary="s",
            source_urls=[],
        )


def test_closure_with_non_http_source_rejected() -> None:
    with pytest.raises(ValidationError):
        CcamlrClosure(
            id="x",
            title="t",
            subarea="48.1",
            type="trigger_closure",
            start_date="2025-01-01",
            status="ACTIVE",
            summary="s",
            source_urls=["javascript:alert(1)"],
        )


def test_is_active_on_handles_past_closure() -> None:
    c = CcamlrClosure(
        id="x",
        title="t",
        subarea="48.1",
        type="trigger_closure",
        start_date="2024-05-15",
        end_date="2024-11-30",
        status="CLOSED_PAST",
        summary="s",
        source_urls=["https://example.org/notice"],
    )
    assert c.is_active_on(date(2024, 6, 1)) is True
    assert c.is_active_on(date(2025, 1, 1)) is False
    assert c.is_active_on(date(2024, 5, 14)) is False


def test_is_active_on_open_ended_active() -> None:
    c = CcamlrClosure(
        id="x",
        title="t",
        subarea="48.1",
        type="trigger_closure",
        start_date="2024-01-01",
        end_date=None,
        status="ACTIVE",
        summary="s",
        source_urls=["https://example.org/notice"],
    )
    assert c.is_active_on(date(2026, 4, 27)) is True


def test_is_active_on_projected_returns_false() -> None:
    c = CcamlrClosure(
        id="x",
        title="t",
        subarea="48.1",
        type="projected_trigger",
        start_date="2026-07-15",
        end_date=None,
        status="PROJECTED",
        summary="s",
        source_urls=["https://example.org/projection"],
    )
    # Projected closures are not "active" — we only show them as forecast.
    assert c.is_active_on(date(2026, 8, 1)) is False


def test_for_subarea_filter() -> None:
    out = load_closures(REAL)
    for_481 = out.for_subarea("48.1")
    assert all("48.1" in c.subarea for c in for_481)


def test_round_trip_through_json(tmp_path: Path) -> None:
    payload = {
        "metadata": {"source": "test", "last_updated": "2026-04-27"},
        "closures": [
            {
                "id": "round-trip",
                "title": "t",
                "subarea": "48.1",
                "type": "trigger_closure",
                "start_date": "2025-08-02",
                "end_date": "2025-11-30",
                "status": "CLOSED_PAST",
                "summary": "s",
                "source_urls": ["https://www.ccamlr.org/x"],
            }
        ],
    }
    p = tmp_path / "closures.json"
    p.write_text(json.dumps(payload), encoding="utf-8")
    out = load_closures(p)
    assert len(out.closures) == 1
    assert out.closures[0].id == "round-trip"


def test_parse_news_index_returns_anchors() -> None:
    html = """
    <html><body>
      <a href="/en/news/2025/notice-fishery-closure-krill-fishery-subarea-481">Notice: Fishery closure of the krill fishery in Subarea 48.1</a>
      <a href="/en/news/2025/another-headline">Another headline that is sufficiently long</a>
      <a href="/en/contact">tiny</a>
    </body></html>
    """
    out = _parse_news_index(html)
    assert any("48.1" in r["title"] for r in out)
    # The anchor with text "tiny" should be filtered (length < 6).
    assert all(len(r["title"]) >= 6 for r in out)


def test_fetch_live_returns_empty_on_failure(monkeypatch) -> None:
    """If the network fails, the helper returns [] rather than raising."""
    out = fetch_live(base_url="http://127.0.0.1:1/never-listening", timeout=0.5)
    assert out == []
