"""Cross-check vessels against IUU and sanctions watchlists.

This is one of the core OSINT primitives used to escalate severity when a
licensed krill vessel — or one of its operators — appears on an
authoritative bad-actor list.

Match precedence
----------------
1. **IMO** match — strongest. IMO numbers are issued per-hull and survive
   flag/name changes, so an IMO hit is a hard fact.
2. **Vessel name + alias** match — strong but not infallible (homonyms exist).
3. **Operator pattern** — used only for the curated ``operator_red_flags``
   list, never for fuzzy matching against arbitrary watchlists.

We *never* match on MMSI alone for sanctions/IUU lookups: MMSIs get reused
when a vessel changes flag, so a stale MMSI on an IUU record does not bind
to the current carrier.
"""
from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

WATCHLIST_PATH = Path("config/watchlists.json")


@dataclass(frozen=True)
class WatchlistHit:
    """A single match against an external watchlist."""

    list_name: str
    record_name: str
    severity: str
    reason: str
    matched_field: str
    matched_value: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "list": self.list_name,
            "record_name": self.record_name,
            "severity": self.severity,
            "reason": self.reason,
            "matched_field": self.matched_field,
            "matched_value": self.matched_value,
        }


class Watchlist:
    """In-memory index of curated IUU + sanctions lists."""

    def __init__(self, path: str | Path = WATCHLIST_PATH) -> None:
        self.path = Path(path)
        self.metadata: dict[str, Any] = {}
        self.iuu: list[dict[str, Any]] = []
        self.ofac: list[dict[str, Any]] = []
        self.uk: list[dict[str, Any]] = []
        self.eu: list[dict[str, Any]] = []
        self.operator_patterns: list[dict[str, Any]] = []
        self._load()

    def _load(self) -> None:
        if not self.path.exists():
            logger.warning("watchlist file %s missing — cross-checks disabled", self.path)
            return
        with self.path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        self.metadata = data.get("metadata", {})
        self.iuu = list(data.get("ccamlr_iuu") or [])
        self.ofac = list(data.get("ofac_sdn_marine") or [])
        self.uk = list(data.get("uk_sanctions_marine") or [])
        self.eu = list(data.get("eu_sanctions_marine") or [])
        self.operator_patterns = list(data.get("operator_red_flags") or [])

    @property
    def all_sanctions(self) -> list[dict[str, Any]]:
        return [*self.ofac, *self.uk, *self.eu]

    # ----- Match helpers ---------------------------------------------------

    @staticmethod
    def _norm(s: str | None) -> str:
        return (s or "").strip().casefold()

    @staticmethod
    def _name_set(record: dict[str, Any]) -> set[str]:
        names = [record.get("name") or ""]
        names.extend(record.get("aliases") or [])
        return {Watchlist._norm(n) for n in names if n}

    def _match_record(
        self,
        record: dict[str, Any],
        list_name: str,
        *,
        imo: str | None,
        name: str | None,
        default_severity: str = "CRITICAL",
    ) -> WatchlistHit | None:
        rec_imo = self._norm(record.get("imo"))
        my_imo = self._norm(imo)
        if rec_imo and my_imo and rec_imo == my_imo:
            return WatchlistHit(
                list_name=record.get("list") or list_name,
                record_name=record.get("name") or "—",
                severity=default_severity,
                reason=record.get("reason") or "Listed on " + (record.get("list") or list_name),
                matched_field="imo",
                matched_value=imo or "",
            )

        my_name = self._norm(name)
        if my_name and my_name in self._name_set(record):
            return WatchlistHit(
                list_name=record.get("list") or list_name,
                record_name=record.get("name") or my_name,
                severity=default_severity,
                reason=record.get("reason") or "Name match on " + (record.get("list") or list_name),
                matched_field="name",
                matched_value=name or "",
            )
        return None

    def check(
        self,
        *,
        imo: str | None = None,
        name: str | None = None,
        operator: str | None = None,
    ) -> list[WatchlistHit]:
        """Return every list hit for the supplied identifiers.

        ``operator`` is matched only against the curated
        ``operator_red_flags`` block — we don't fuzzy-match operators against
        IUU records (too many shared corporate names).
        """
        hits: list[WatchlistHit] = []

        for record in self.iuu:
            h = self._match_record(record, "CCAMLR-IUU", imo=imo, name=name, default_severity="CRITICAL")
            if h:
                hits.append(h)
        for record in self.ofac:
            h = self._match_record(record, "OFAC-SDN", imo=imo, name=name, default_severity="CRITICAL")
            if h:
                hits.append(h)
        for record in self.uk:
            h = self._match_record(record, "UK-SANCTIONS", imo=imo, name=name, default_severity="CRITICAL")
            if h:
                hits.append(h)
        for record in self.eu:
            h = self._match_record(record, "EU-SANCTIONS", imo=imo, name=name, default_severity="CRITICAL")
            if h:
                hits.append(h)

        op_n = self._norm(operator)
        if op_n:
            for pat in self.operator_patterns:
                pattern = self._norm(pat.get("operator_pattern"))
                if pattern and pattern in op_n:
                    hits.append(WatchlistHit(
                        list_name="OPERATOR-WATCH",
                        record_name=pat.get("operator_pattern", ""),
                        severity=pat.get("severity") or "WATCH",
                        reason=pat.get("reason") or "Operator pattern match",
                        matched_field="operator",
                        matched_value=operator or "",
                    ))

        return hits


def load_default() -> Watchlist:
    """Convenience loader using :data:`WATCHLIST_PATH`."""
    return Watchlist()
