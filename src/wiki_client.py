"""Wikidata + Wikipedia background lookup — free, open, no API key.

For each tracked vessel operator we resolve:

* a **Wikidata** entity (Q-id) by label search
* a curated subset of structured claims (headquarters country, founded
  year, parent organisation, official website, ticker symbol)
* the **Wikipedia** article summary + lead image when an English
  article exists

The endpoints used here are public utilities of the Wikimedia
Foundation. They have no rate quota for moderate use but we still cache
each operator on disk for 7 days because:

* operator metadata changes on a quarterly cadence at most
* we serve the same payload from the FastAPI endpoint and from the
  weekly report — sharing the cache keeps both fresh together

The whole module degrades to ``None`` on every failure mode: a journalist
hits the live page, sees the OSINT data they expect, and only the
"Background" section vanishes if Wikipedia is unreachable.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx

logger = logging.getLogger(__name__)

WIKIDATA_API = os.getenv("WIKIDATA_API", "https://www.wikidata.org/w/api.php")
WIKIDATA_ENTITY = os.getenv(
    "WIKIDATA_ENTITY", "https://www.wikidata.org/wiki/Special:EntityData"
)
WIKIPEDIA_REST = os.getenv("WIKIPEDIA_REST", "https://en.wikipedia.org/api/rest_v1")

DEFAULT_CACHE_DIR = Path(os.getenv("WIKI_CACHE_DIR", "data/cache/wiki"))
DEFAULT_TTL_SECONDS = int(os.getenv("WIKI_TTL_SECONDS", str(7 * 24 * 3600)))
DEFAULT_TIMEOUT_SECONDS = float(os.getenv("WIKI_TIMEOUT_SECONDS", "8"))
USER_AGENT = (
    "krill-watch/0.2 (+https://github.com/breaching/krill-watch; "
    "OSINT pipeline for the Captain Paul Watson Foundation)"
)

# Wikidata properties we care about for an operator company entity.
PROP_COUNTRY = "P17"
PROP_HEADQUARTERS = "P159"
PROP_INCEPTION = "P571"
PROP_PARENT_ORG = "P749"
PROP_WEBSITE = "P856"
PROP_TICKER = "P249"
PROP_INDUSTRY = "P452"
PROP_OPENCORPORATES_ID = "P1320"


@dataclass
class OperatorBackground:
    """Editorial-grade background payload for a vessel operator."""

    query: str
    wikidata_id: str | None
    wikidata_url: str | None
    label: str | None
    description: str | None
    country: str | None
    headquarters: str | None
    founded: str | None  # ISO date or year as string — depends on Wikidata precision
    parent_organisation: str | None
    industry: str | None
    website: str | None
    ticker: str | None
    opencorporates_id: str | None
    wikipedia_title: str | None
    wikipedia_url: str | None
    wikipedia_extract: str | None
    wikipedia_thumbnail: str | None  # Image URL (lead image), if any

    def to_dict(self) -> dict[str, Any]:
        return {
            "query": self.query,
            "wikidata_id": self.wikidata_id,
            "wikidata_url": self.wikidata_url,
            "label": self.label,
            "description": self.description,
            "country": self.country,
            "headquarters": self.headquarters,
            "founded": self.founded,
            "parent_organisation": self.parent_organisation,
            "industry": self.industry,
            "website": self.website,
            "ticker": self.ticker,
            "opencorporates_id": self.opencorporates_id,
            "wikipedia_title": self.wikipedia_title,
            "wikipedia_url": self.wikipedia_url,
            "wikipedia_extract": self.wikipedia_extract,
            "wikipedia_thumbnail": self.wikipedia_thumbnail,
        }


# ---------- Cache helpers ----------------------------------------------------


def _cache_key(query: str) -> str:
    norm = re.sub(r"\s+", " ", query.strip().casefold())
    return hashlib.sha1(norm.encode("utf-8")).hexdigest()[:20]


def _read_cache(cache_dir: Path, key: str, ttl_seconds: int) -> dict[str, Any] | None:
    path = cache_dir / f"{key}.json"
    if not path.exists():
        return None
    try:
        if time.time() - path.stat().st_mtime > ttl_seconds:
            return None
        with path.open("r", encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, json.JSONDecodeError):
        return None


def _write_cache(cache_dir: Path, key: str, payload: dict[str, Any]) -> None:
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = cache_dir / f"{key}.json"
    tmp = path.with_suffix(".tmp")
    try:
        with tmp.open("w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, indent=2)
        tmp.replace(path)
    except OSError as exc:
        logger.debug("wiki cache write failed for %s: %s", key, exc)


# ---------- Wikidata helpers -------------------------------------------------


def _first_claim_value(
    claims: dict[str, Any],
    pid: str,
) -> Any | None:
    """Return the ``mainsnak.datavalue.value`` of the first claim for a property.

    Wikidata's JSON dump is deeply nested; this helper hides the navigation
    so the caller can deal with simple Python types.
    """
    items = claims.get(pid) or []
    for item in items:
        if (item.get("rank") or "normal") == "deprecated":
            continue
        snak = (item.get("mainsnak") or {})
        if snak.get("snaktype") != "value":
            continue
        dv = snak.get("datavalue") or {}
        return dv.get("value")
    return None


def _format_inception(value: Any) -> str | None:
    """Wikidata 'time' values look like ``+1991-01-01T00:00:00Z`` with a
    precision integer. We expose the year for ≤ year-precision, full date
    otherwise — keeps the UI compact without losing information."""
    if not isinstance(value, dict):
        return None
    iso = value.get("time")
    precision = value.get("precision")
    if not isinstance(iso, str):
        return None
    # Strip the leading "+" and possibly the time portion.
    iso = iso.lstrip("+")
    year_match = re.match(r"(\d{1,4})", iso)
    year = year_match.group(1) if year_match else iso
    if isinstance(precision, int) and precision <= 9:
        return year
    if "T" in iso:
        return iso.split("T")[0]
    return year


# ---------- Client -----------------------------------------------------------


class WikiClient:
    """Resolve operator background from Wikidata + Wikipedia.

    Synchronous and async entry points share the same disk cache so the
    weekly report (sync) and the FastAPI endpoint (async) agree on a
    canonical payload.
    """

    def __init__(
        self,
        *,
        cache_dir: Path = DEFAULT_CACHE_DIR,
        ttl_seconds: int = DEFAULT_TTL_SECONDS,
        timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
        user_agent: str = USER_AGENT,
    ) -> None:
        self.cache_dir = Path(cache_dir)
        self.ttl_seconds = int(ttl_seconds)
        self.timeout_seconds = float(timeout_seconds)
        self.user_agent = user_agent

    # -- HTTP plumbing --------------------------------------------------------

    def _headers(self) -> dict[str, str]:
        # Wikimedia REST APIs require a UA that identifies the caller —
        # they return 403 to anonymous python-requests / generic agents.
        return {
            "user-agent": self.user_agent,
            "accept": "application/json",
        }

    # -- Resolution ----------------------------------------------------------

    def resolve_sync(self, query: str) -> OperatorBackground | None:
        """Resolve an operator name to an OperatorBackground; cached on disk."""
        if not query or not query.strip():
            return None
        key = _cache_key(query)
        cached = _read_cache(self.cache_dir, key, self.ttl_seconds)
        if cached is not None:
            return _from_cache(cached)
        try:
            with httpx.Client(timeout=self.timeout_seconds, headers=self._headers()) as client:
                payload = self._resolve_with_client(client, query)
        except httpx.HTTPError as exc:
            logger.info("wiki: resolve failed for %r — %s (degraded)", query, exc)
            payload = _empty_payload(query)
        _write_cache(self.cache_dir, key, payload)
        return _from_cache(payload)

    async def resolve_async(self, query: str) -> OperatorBackground | None:
        if not query or not query.strip():
            return None
        key = _cache_key(query)
        cached = _read_cache(self.cache_dir, key, self.ttl_seconds)
        if cached is not None:
            return _from_cache(cached)
        try:
            async with httpx.AsyncClient(
                timeout=self.timeout_seconds, headers=self._headers()
            ) as client:
                payload = await self._resolve_with_async_client(client, query)
        except httpx.HTTPError as exc:
            logger.info("wiki: async resolve failed for %r — %s (degraded)", query, exc)
            payload = _empty_payload(query)
        _write_cache(self.cache_dir, key, payload)
        return _from_cache(payload)

    # -- Sync impl -----------------------------------------------------------

    def _resolve_with_client(
        self, client: httpx.Client, query: str
    ) -> dict[str, Any]:
        qid = self._search_entity_sync(client, query)
        payload = _empty_payload(query)
        if not qid:
            return payload
        entity = self._fetch_entity_sync(client, qid)
        if not entity:
            return payload
        payload.update(_extract_claims(qid, entity, client=client))
        wp_title = _wikipedia_title(entity)
        if wp_title:
            payload["wikipedia_title"] = wp_title
            payload["wikipedia_url"] = f"https://en.wikipedia.org/wiki/{quote(wp_title.replace(' ', '_'))}"
            summary = self._fetch_wikipedia_summary_sync(client, wp_title)
            if summary:
                payload["wikipedia_extract"] = summary.get("extract")
                thumb = (summary.get("thumbnail") or {}).get("source")
                if isinstance(thumb, str) and thumb.startswith("http"):
                    payload["wikipedia_thumbnail"] = thumb
        return payload

    def _search_entity_sync(self, client: httpx.Client, query: str) -> str | None:
        # Refuse placeholder strings — they yield spurious hits.
        if _is_placeholder_query(query):
            return None
        params = {
            "action": "wbsearchentities",
            "search": query,
            "language": "en",
            "format": "json",
            "limit": 3,
            "type": "item",
        }
        # Try a series of progressively cleaner queries until one returns
        # a hit. Each step drops a different layer of noise:
        #   1. Original string
        #   2. Without parenthetical aliases / "/" suffix
        #   3. Without the trailing corporate suffix (Kaisha, Ltd, Co, …)
        seen: set[str] = set()
        for candidate in (
            query,
            _strip_aliases(query),
            _strip_corp_suffix(_strip_aliases(query)),
        ):
            cand = (candidate or "").strip()
            if not cand or cand in seen:
                continue
            seen.add(cand)
            params["search"] = cand
            r = client.get(WIKIDATA_API, params=params)
            r.raise_for_status()
            qid = _pick_top_search_result(r.json())
            if qid:
                return qid
        return None

    def _fetch_entity_sync(
        self, client: httpx.Client, qid: str
    ) -> dict[str, Any] | None:
        url = f"{WIKIDATA_ENTITY}/{qid}.json"
        r = client.get(url)
        r.raise_for_status()
        data = r.json()
        return (data.get("entities") or {}).get(qid)

    def _fetch_wikipedia_summary_sync(
        self, client: httpx.Client, title: str
    ) -> dict[str, Any] | None:
        url = f"{WIKIPEDIA_REST}/page/summary/{quote(title.replace(' ', '_'))}"
        r = client.get(url)
        if r.status_code == 404:
            return None
        r.raise_for_status()
        return r.json()

    # -- Async impl ----------------------------------------------------------

    async def _resolve_with_async_client(
        self, client: httpx.AsyncClient, query: str
    ) -> dict[str, Any]:
        qid = await self._search_entity_async(client, query)
        payload = _empty_payload(query)
        if not qid:
            return payload
        entity = await self._fetch_entity_async(client, qid)
        if not entity:
            return payload
        payload.update(
            await _extract_claims_async(qid, entity, client)
        )
        wp_title = _wikipedia_title(entity)
        if wp_title:
            payload["wikipedia_title"] = wp_title
            payload["wikipedia_url"] = f"https://en.wikipedia.org/wiki/{quote(wp_title.replace(' ', '_'))}"
            summary = await self._fetch_wikipedia_summary_async(client, wp_title)
            if summary:
                payload["wikipedia_extract"] = summary.get("extract")
                thumb = (summary.get("thumbnail") or {}).get("source")
                if isinstance(thumb, str) and thumb.startswith("http"):
                    payload["wikipedia_thumbnail"] = thumb
        return payload

    async def _search_entity_async(
        self, client: httpx.AsyncClient, query: str
    ) -> str | None:
        # Same shape as :meth:`_search_entity_sync` — refer to that for the
        # cascading-query rationale.
        if _is_placeholder_query(query):
            return None
        params = {
            "action": "wbsearchentities",
            "search": query,
            "language": "en",
            "format": "json",
            "limit": 3,
            "type": "item",
        }
        seen: set[str] = set()
        for candidate in (
            query,
            _strip_aliases(query),
            _strip_corp_suffix(_strip_aliases(query)),
        ):
            cand = (candidate or "").strip()
            if not cand or cand in seen:
                continue
            seen.add(cand)
            params["search"] = cand
            r = await client.get(WIKIDATA_API, params=params)
            r.raise_for_status()
            qid = _pick_top_search_result(r.json())
            if qid:
                return qid
        return None

    async def _fetch_entity_async(
        self, client: httpx.AsyncClient, qid: str
    ) -> dict[str, Any] | None:
        url = f"{WIKIDATA_ENTITY}/{qid}.json"
        r = await client.get(url)
        r.raise_for_status()
        return (r.json().get("entities") or {}).get(qid)

    async def _fetch_wikipedia_summary_async(
        self, client: httpx.AsyncClient, title: str
    ) -> dict[str, Any] | None:
        url = f"{WIKIPEDIA_REST}/page/summary/{quote(title.replace(' ', '_'))}"
        r = await client.get(url)
        if r.status_code == 404:
            return None
        r.raise_for_status()
        return r.json()


# ---------- Pure helpers shared by sync/async paths --------------------------


def _empty_payload(query: str) -> dict[str, Any]:
    return {
        "query": query,
        "wikidata_id": None,
        "wikidata_url": None,
        "label": None,
        "description": None,
        "country": None,
        "headquarters": None,
        "founded": None,
        "parent_organisation": None,
        "industry": None,
        "website": None,
        "ticker": None,
        "opencorporates_id": None,
        "wikipedia_title": None,
        "wikipedia_url": None,
        "wikipedia_extract": None,
        "wikipedia_thumbnail": None,
    }


def _from_cache(payload: dict[str, Any]) -> OperatorBackground:
    return OperatorBackground(
        query=str(payload.get("query") or ""),
        wikidata_id=payload.get("wikidata_id"),
        wikidata_url=payload.get("wikidata_url"),
        label=payload.get("label"),
        description=payload.get("description"),
        country=payload.get("country"),
        headquarters=payload.get("headquarters"),
        founded=payload.get("founded"),
        parent_organisation=payload.get("parent_organisation"),
        industry=payload.get("industry"),
        website=payload.get("website"),
        ticker=payload.get("ticker"),
        opencorporates_id=payload.get("opencorporates_id"),
        wikipedia_title=payload.get("wikipedia_title"),
        wikipedia_url=payload.get("wikipedia_url"),
        wikipedia_extract=payload.get("wikipedia_extract"),
        wikipedia_thumbnail=payload.get("wikipedia_thumbnail"),
    )


_PLACEHOLDER_QUERIES: frozenset[str] = frozenset(
    {"tbd", "unknown", "n/a", "na", "?", "-", "—"}
)

# Trailing tokens that turn ``Kyodo Senpaku Kaisha`` into ``Kyodo Senpaku``,
# matching how Wikidata typically labels the canonical entity for a
# corporation. Order matters — longer / more-specific suffixes first so they
# are stripped before shorter generic ones.
_CORP_SUFFIXES: tuple[str, ...] = (
    "Kabushiki Kaisha",
    "Foundation",
    "Corporation",
    "Industries",
    "Enterprises",
    "Enterprise",
    "Holdings",
    "Holding",
    "Company",
    "Limited",
    "Kaisha",
    "Group",
    "Corp.",
    "Corp",
    "GmbH",
    "S.A.",
    "S.A",
    "SA",
    "Inc.",
    "Inc",
    "Ltd.",
    "Ltd",
    "Co.",
    "Co",
)


def _is_placeholder_query(query: str) -> bool:
    """Detect operator strings we should never send to Wikidata.

    "TBD", "Unknown" and friends are fleet-roster placeholders that yield
    spurious hits like Q-ids for unrelated entities (e.g. Wikidata returns
    a destroyer ship for ``"TBD"``). Returning early avoids the network
    round-trip and keeps the dossier blank rather than misleading.
    """
    if not query:
        return True
    norm = query.strip().casefold()
    return norm in _PLACEHOLDER_QUERIES or len(norm) < 3


def _strip_aliases(query: str) -> str:
    """Drop trailing parenthetical aliases (and similar suffixes) from an
    operator label so Wikidata's full-text search can match the canonical
    company name.

    Example: ``"Aker BioMarine (Aker QRILL)"`` → ``"Aker BioMarine"``. The
    upstream ``wbsearchentities`` does an exact-prefix match on the entered
    string, so any extra characters (parens, slashes, "/", "—") cause an
    empty hit list. We don't lose precision: the canonical name is still
    matched against the relevance heuristic in :func:`_pick_top_search_result`.
    """
    # Strip the first "(...)" group and anything after it, plus the
    # following whitespace. Also handle "X / Y", "X — Y", "X - Y" splits.
    cleaned = re.sub(r"\s*\([^)]*\)\s*.*$", "", query).strip()
    if not cleaned:
        cleaned = query
    cleaned = re.split(r"\s+(?:/|—|–|-)\s+", cleaned, maxsplit=1)[0].strip()
    return cleaned or query


def _strip_corp_suffix(query: str) -> str:
    """Trim a single trailing corporate suffix (e.g. "Kaisha", "Ltd").

    Wikidata's canonical entity often omits the suffix — ``Kyodo Senpaku``
    is the entity, ``Kyodo Senpaku Kaisha`` returns no hit. We try this
    trim AFTER :func:`_strip_aliases` has already removed parens.
    """
    s = query.strip()
    if not s:
        return query
    for suffix in _CORP_SUFFIXES:
        # Match case-insensitively, optionally followed by a trailing comma
        # or period. Anchor at end-of-string so we don't touch internal
        # occurrences ("Kaisha Ltd Co.").
        m = re.search(
            rf"(?i)\s+{re.escape(suffix)}\.?\s*$",
            s,
        )
        if m:
            trimmed = s[: m.start()].rstrip(", .;").strip()
            if trimmed and trimmed != s:
                return trimmed
    return query


def _pick_top_search_result(data: dict[str, Any]) -> str | None:
    """Return the Wikidata Q-id of the most-relevant search result.

    We prefer hits whose description hints at company/organisation/business
    over plain people, and skip disambiguation pages. ``wbsearchentities``
    already orders by relevance so the heuristic mostly preserves order
    while pruning irrelevant top hits.
    """
    hits = data.get("search") or []
    if not hits:
        return None
    business_hint = re.compile(
        r"\b(company|corporation|firm|business|operator|enterprise|organisation|organization|fishing|seafood|fishery|marine|consortium|holding|group)\b",
        re.IGNORECASE,
    )
    for hit in hits:
        desc = str(hit.get("description") or "")
        if "disambiguation" in desc.lower():
            continue
        if business_hint.search(desc):
            return hit.get("id")
    # Fall back to the first non-disambiguation hit.
    for hit in hits:
        desc = str(hit.get("description") or "")
        if "disambiguation" in desc.lower():
            continue
        return hit.get("id")
    return None


def _wikipedia_title(entity: dict[str, Any]) -> str | None:
    sitelinks = entity.get("sitelinks") or {}
    en = sitelinks.get("enwiki") or {}
    title = en.get("title")
    return str(title) if isinstance(title, str) and title else None


# ---------- Claim extraction (sync + async share the result via callbacks) ---


def _extract_claims(
    qid: str,
    entity: dict[str, Any],
    *,
    client: httpx.Client | None,
) -> dict[str, Any]:
    """Synchronous claim extraction. ``client`` is used to resolve linked
    entities (country, headquarters, parent org) into human labels.

    The async path delegates to ``_extract_claims_async`` instead.
    """
    out: dict[str, Any] = {
        "wikidata_id": qid,
        "wikidata_url": f"https://www.wikidata.org/wiki/{qid}",
    }
    labels = entity.get("labels") or {}
    descriptions = entity.get("descriptions") or {}
    en_label = (labels.get("en") or {}).get("value")
    en_desc = (descriptions.get("en") or {}).get("value")
    if isinstance(en_label, str):
        out["label"] = en_label
    if isinstance(en_desc, str):
        out["description"] = en_desc

    claims = entity.get("claims") or {}
    inception = _first_claim_value(claims, PROP_INCEPTION)
    out["founded"] = _format_inception(inception)

    website = _first_claim_value(claims, PROP_WEBSITE)
    if isinstance(website, str):
        out["website"] = website

    ticker = _first_claim_value(claims, PROP_TICKER)
    if isinstance(ticker, str):
        out["ticker"] = ticker
    elif isinstance(ticker, dict) and ticker.get("text"):
        out["ticker"] = ticker.get("text")

    oc_id = _first_claim_value(claims, PROP_OPENCORPORATES_ID)
    if isinstance(oc_id, str):
        out["opencorporates_id"] = oc_id

    # Country / HQ / parent / industry are entity references; resolve
    # the Q-id → label lazily, only if a sync HTTP client is available
    # (the async path runs the equivalent in `_extract_claims_async`).
    if client is not None:
        out["country"] = _resolve_entity_label_sync(
            client, _ref_qid(_first_claim_value(claims, PROP_COUNTRY))
        )
        out["headquarters"] = _resolve_entity_label_sync(
            client, _ref_qid(_first_claim_value(claims, PROP_HEADQUARTERS))
        )
        out["parent_organisation"] = _resolve_entity_label_sync(
            client, _ref_qid(_first_claim_value(claims, PROP_PARENT_ORG))
        )
        out["industry"] = _resolve_entity_label_sync(
            client, _ref_qid(_first_claim_value(claims, PROP_INDUSTRY))
        )
    return out


async def _extract_claims_async(
    qid: str,
    entity: dict[str, Any],
    client: httpx.AsyncClient,
) -> dict[str, Any]:
    out = _extract_claims(qid, entity, client=None)
    claims = entity.get("claims") or {}
    out["country"] = await _resolve_entity_label_async(
        client, _ref_qid(_first_claim_value(claims, PROP_COUNTRY))
    )
    out["headquarters"] = await _resolve_entity_label_async(
        client, _ref_qid(_first_claim_value(claims, PROP_HEADQUARTERS))
    )
    out["parent_organisation"] = await _resolve_entity_label_async(
        client, _ref_qid(_first_claim_value(claims, PROP_PARENT_ORG))
    )
    out["industry"] = await _resolve_entity_label_async(
        client, _ref_qid(_first_claim_value(claims, PROP_INDUSTRY))
    )
    return out


def _ref_qid(value: Any) -> str | None:
    if isinstance(value, dict):
        qid = value.get("id")
        if isinstance(qid, str) and qid.startswith("Q"):
            return qid
    return None


def _resolve_entity_label_sync(
    client: httpx.Client, qid: str | None
) -> str | None:
    if not qid:
        return None
    url = f"{WIKIDATA_ENTITY}/{qid}.json"
    try:
        r = client.get(url)
        r.raise_for_status()
        data = r.json()
    except httpx.HTTPError:
        return None
    entity = (data.get("entities") or {}).get(qid) or {}
    label = ((entity.get("labels") or {}).get("en") or {}).get("value")
    return str(label) if isinstance(label, str) else None


async def _resolve_entity_label_async(
    client: httpx.AsyncClient, qid: str | None
) -> str | None:
    if not qid:
        return None
    url = f"{WIKIDATA_ENTITY}/{qid}.json"
    try:
        r = await client.get(url)
        r.raise_for_status()
        data = r.json()
    except httpx.HTTPError:
        return None
    entity = (data.get("entities") or {}).get(qid) or {}
    label = ((entity.get("labels") or {}).get("en") or {}).get("value")
    return str(label) if isinstance(label, str) else None


# ---------- Module-level convenience -----------------------------------------


_DEFAULT_CLIENT: WikiClient | None = None


def default_client() -> WikiClient:
    global _DEFAULT_CLIENT
    if _DEFAULT_CLIENT is None:
        _DEFAULT_CLIENT = WikiClient()
    return _DEFAULT_CLIENT


# Make asyncio happy on Windows when this module is imported by the FastAPI
# lifespan (asyncio.WindowsProactorEventLoopPolicy is the default on
# Python 3.10+, but `httpx.AsyncClient` does its own event-loop dance).
__all__ = [
    "OperatorBackground",
    "WikiClient",
    "default_client",
]
