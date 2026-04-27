"""Transparent severity scoring engine.

Rules live in ``config/severity_rules.json`` and produce a *trace* — every
rule that fired, the reason it fired, the score it contributed — so the UI
can answer the journalist / CCAMLR commissioner question: "why is this vessel
flagged SUSPICIOUS?"

Three rule kinds, each named in the JSON:

* **watchlist** — fires when a watchlist hit's ``list`` matches one of
  ``lists``. ``hard_critical`` short-circuits to CRITICAL. A non-critical
  hit may set ``floor_score`` to bump the running total to at least N.
* **threshold** — fires when ``field`` (dotted path into the profile)
  is >= ``min`` and (optionally) <= ``max``. Adds ``score`` points.
  ``hard_critical`` short-circuits to CRITICAL.
* **passthrough** — fires whenever ``field`` is > 0; adds
  ``min(field_value, cap) * score_per_unit`` points.

Rules higher in the list are evaluated first. The first ``hard_critical``
match wins immediately — no need to evaluate the rest.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)


def _dig(d: Any, dotted: str) -> Any:
    """Pull a dotted-path field out of a nested mapping. Returns 0 if missing."""
    cur: Any = d
    for part in dotted.split("."):
        if not isinstance(cur, dict):
            return 0
        cur = cur.get(part)
    return cur if cur is not None else 0


class SeverityEngine:
    """Score a vessel profile against an external rules file."""

    def __init__(self, rules_path: str | Path = "config/severity_rules.json") -> None:
        self.rules_path = Path(rules_path)
        self._rules: list[dict[str, Any]] = []
        self._tiers: list[dict[str, Any]] = []
        self._meta: dict[str, Any] = {}
        self.reload()

    def reload(self) -> None:
        """Re-read the rules file. Called on init; safe to call again at runtime."""
        if not self.rules_path.exists():
            logger.warning("severity rules file missing at %s", self.rules_path)
            self._rules = []
            self._tiers = [{"name": "NORMAL", "min_score": 0}]
            self._meta = {}
            return
        with self.rules_path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        self._meta = data.get("metadata", {})
        self._rules = list(data.get("rules", []))
        # Tiers sorted descending by min_score so the first match in score()
        # is the right one.
        self._tiers = sorted(
            data.get("tiers", []),
            key=lambda t: t["min_score"],
            reverse=True,
        )

    def score(self, profile: dict[str, Any]) -> dict[str, Any]:
        """Score a profile and return ``{severity, score, trace, rules_version}``.

        The trace is a list of contributions, each shaped:
            {"id": str, "reason": str, "score": int, "critical": bool}

        A trace entry with ``critical=True`` short-circuits scoring to CRITICAL.
        """
        risk = profile.get("risk") or {}
        watchlist_hits: list[dict[str, Any]] = risk.get("watchlist_hits") or []
        hit_lists = {(h.get("list") or "").upper() for h in watchlist_hits}

        trace: list[dict[str, Any]] = []
        total = 0
        floor = 0

        for rule in self._rules:
            kind = rule.get("kind")
            rid = rule.get("id", "?")
            reason = rule.get("reason", rid)
            critical = bool(rule.get("hard_critical"))

            if kind == "watchlist":
                target = {x.upper() for x in (rule.get("lists") or [])}
                if hit_lists & target:
                    if critical:
                        trace.append({"id": rid, "reason": reason, "score": 0, "critical": True})
                        return self._finalize(severity="CRITICAL", trace=trace, total=0)
                    s = int(rule.get("score", 0))
                    total += s
                    if "floor_score" in rule:
                        floor = max(floor, int(rule["floor_score"]))
                    trace.append({"id": rid, "reason": reason, "score": s, "critical": False})

            elif kind == "threshold":
                value = _dig(profile, rule.get("field", ""))
                try:
                    n = float(value)
                except (TypeError, ValueError):
                    continue
                lo = rule.get("min", 0)
                hi = rule.get("max")
                if n >= lo and (hi is None or n <= hi):
                    if critical:
                        trace.append({"id": rid, "reason": reason, "score": 0, "critical": True})
                        return self._finalize(severity="CRITICAL", trace=trace, total=0)
                    s = int(rule.get("score", 0))
                    total += s
                    trace.append({"id": rid, "reason": reason, "score": s, "critical": False})

            elif kind == "passthrough":
                value = _dig(profile, rule.get("field", ""))
                try:
                    n = float(value)
                except (TypeError, ValueError):
                    continue
                if n <= 0:
                    continue
                cap = rule.get("cap")
                units = min(n, cap) if cap is not None else n
                per = float(rule.get("score_per_unit", 1))
                s = int(units * per)
                if s == 0:
                    continue
                total += s
                trace.append({"id": rid, "reason": reason, "score": s, "critical": False})

            else:
                logger.debug("unknown severity rule kind: %s", kind)

        total = max(total, floor)

        severity = "NORMAL"
        for tier in self._tiers:
            if total >= int(tier["min_score"]):
                severity = tier["name"]
                break

        return self._finalize(severity=severity, trace=trace, total=total)

    def _finalize(self, severity: str, trace: list[dict[str, Any]], total: int) -> dict[str, Any]:
        return {
            "severity": severity,
            "score": total,
            "trace": trace,
            "rules_version": self._meta.get("version", "0"),
        }
