"""CCAMLR fishery notifications & seasonal closures.

The Source-of-truth file is ``config/ccamlr_closures.json``. Each entry must
cite a public URL — the loader rejects records without ``source_urls`` to keep
unverifiable closures out of the dashboard.

Why curated JSON rather than a live scraper?

* CCAMLR does not publish fishery notifications via a stable API. The HTML
  pages move and change between meetings, so a hard-coded HTML parser is
  fragile and would silently break the dashboard.
* The campaign-relevant signal — *which subareas closed when, citing which
  conservation measure* — is small enough (single-digit notices per season)
  to maintain by hand from the official PDFs.

The optional :func:`fetch_live` is provided for operators who want to augment
the curated file from the public CCAMLR news index. It is best-effort and
returns ``[]`` on any HTTP / parse error rather than raising — so a network
outage never breaks ``/api/closures``.
"""
from __future__ import annotations

import json
import logging
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any, Literal

import httpx
from pydantic import BaseModel, Field, field_validator

log = logging.getLogger(__name__)

ClosureStatus = Literal[
    "ACTIVE",
    "CLOSED_PAST",
    "EXPIRED",
    "BLOCKED",
    "PROJECTED",
]
ClosureType = Literal[
    "trigger_closure",
    "interim_limit",
    "policy_block",
    "projected_trigger",
    "seasonal",
]


class CcamlrClosure(BaseModel):
    """A single CCAMLR closure / fishery notification."""

    id: str
    title: str
    subarea: str
    type: ClosureType
    start_date: str
    end_date: str | None = None
    status: ClosureStatus
    summary: str
    source_urls: list[str] = Field(default_factory=list)

    @field_validator("source_urls")
    @classmethod
    def _at_least_one_source(cls, v: list[str]) -> list[str]:
        if not v:
            raise ValueError("closure must cite at least one source URL")
        for u in v:
            if not u.startswith(("http://", "https://")):
                raise ValueError(f"source URL must be http(s): {u!r}")
        return v

    @field_validator("start_date", "end_date")
    @classmethod
    def _iso_date(cls, v: str | None) -> str | None:
        if v is None:
            return None
        # Round-trip through date() to fail loudly on malformed dates.
        date.fromisoformat(v)
        return v

    def is_active_on(self, today: date | None = None) -> bool:
        """Was this closure active on ``today`` (default: now)?"""
        if today is None:
            today = datetime.now(UTC).date()
        try:
            start = date.fromisoformat(self.start_date)
        except ValueError:
            return False
        if today < start:
            return False
        if self.end_date is None:
            return self.status == "ACTIVE"
        try:
            end = date.fromisoformat(self.end_date)
        except ValueError:
            return False
        return today <= end


class CcamlrClosureMetadata(BaseModel):
    source: str
    last_updated: str
    notes: str | None = None


class CcamlrClosureFile(BaseModel):
    metadata: CcamlrClosureMetadata
    closures: list[CcamlrClosure] = Field(default_factory=list)

    def for_subarea(self, subarea: str) -> list[CcamlrClosure]:
        """Closures whose subarea string contains the given subarea."""
        return [c for c in self.closures if subarea in c.subarea]

    def active_on(self, today: date | None = None) -> list[CcamlrClosure]:
        return [c for c in self.closures if c.is_active_on(today)]


def load_closures(path: str | Path = "config/ccamlr_closures.json") -> CcamlrClosureFile:
    """Load and validate the curated closure file."""
    p = Path(path)
    if not p.exists():
        return CcamlrClosureFile(
            metadata=CcamlrClosureMetadata(source="empty", last_updated="—"),
            closures=[],
        )
    with p.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    return CcamlrClosureFile.model_validate(data)


def fetch_live(
    *,
    timeout: float = 10.0,
    base_url: str = "https://www.ccamlr.org/en/news",
) -> list[dict[str, Any]]:
    """Best-effort fetch of the public CCAMLR news index.

    Returns a list of ``{"title", "url", "published"}`` dicts on success, or
    an empty list on any error. We do not parse the bodies — the curated
    JSON file is canonical for structured fields. This helper exists so an
    operator can verify connectivity and surface unread headlines in a
    follow-up tab.
    """
    try:
        with httpx.Client(timeout=timeout, follow_redirects=True) as client:
            r = client.get(base_url)
            r.raise_for_status()
        return _parse_news_index(r.text)
    except Exception as exc:  # noqa: BLE001 - intentional broad catch
        log.warning("CCAMLR live fetch failed: %s", exc)
        return []


def _parse_news_index(html: str) -> list[dict[str, Any]]:
    """Extract anchor + headline pairs from the CCAMLR news page.

    Deliberately tolerant: any structural change to the page yields ``[]``
    rather than crashing the worker.
    """
    import re

    # Anchor pattern: <a href="/en/news/2025/...">Some headline</a>
    pattern = re.compile(
        r'<a[^>]+href="(/en/news/[^"]+)"[^>]*>([^<]{6,200})</a>',
        re.IGNORECASE,
    )
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for href, title in pattern.findall(html):
        url = f"https://www.ccamlr.org{href}"
        if url in seen:
            continue
        seen.add(url)
        clean_title = re.sub(r"\s+", " ", title).strip()
        if not clean_title:
            continue
        out.append({"title": clean_title, "url": url, "published": None})
        if len(out) >= 50:
            break
    return out
