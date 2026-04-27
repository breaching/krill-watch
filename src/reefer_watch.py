"""Reefer (refrigerated cargo carrier) watchlist + counterparty extraction.

A krill trawler that meets a refrigerated cargo vessel at sea is most likely
transshipping its catch. The counterparty's *identity* — and especially
*ownership* — is the highest-value evidentiary artefact for the campaign:
it links a fishing event to a beneficial owner downstream.

This module:

1. Loads ``config/reefer_watchlist.json`` — a curated, source-cited list of
   reefers known to service the Antarctic krill fleet.
2. Walks GFW v3 ``encounter`` events and extracts the counterparty (the
   vessel the queried trawler met). GFW exposes the counterparty under a few
   different field paths; we accept any of them.
3. Matches the counterparty against the watchlist on IMO first, name second.

The match output is a list of dicts safe to embed in the OSINT profile JSON.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

REEFER_PATH = Path("config/reefer_watchlist.json")


def load_reefers(path: str | Path = REEFER_PATH) -> list[dict[str, Any]]:
    """Return the curated reefer entries (or [] if the file is absent)."""
    p = Path(path)
    if not p.exists():
        logger.warning("reefer watchlist %s missing — counterparty checks disabled", p)
        return []
    with p.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    return list(data.get("reefers") or [])


def _norm(value: str | None) -> str:
    return (value or "").strip().casefold()


def extract_counterparty(event: dict[str, Any]) -> dict[str, Any] | None:
    """Pull a counterparty descriptor from a GFW encounter event.

    GFW v3 encounter events expose the *queried* vessel and the *encountered*
    one in different fields depending on dataset version. We probe a list of
    candidate paths and return the first that yields a usable record::

        event.encounter.encounteredVessel
        event.encounter.vessel  (when it differs from the queried vessel)
        event.encountered_vessel
        event.relatedVessels[0]

    Returns:
        ``{"name", "id", "ssvid", "imo", "flag"}`` with whichever fields were
        present, or ``None`` if no counterparty data was found.
    """
    if not isinstance(event, dict):
        return None

    candidates: list[dict[str, Any]] = []

    enc = event.get("encounter") or {}
    if isinstance(enc, dict):
        ev = enc.get("encounteredVessel") or enc.get("encountered_vessel")
        if isinstance(ev, dict):
            candidates.append(ev)
        # Some payloads put the counterparty under encounter.vessel and the
        # queried vessel under encounter.mainVessel — fall through to also
        # consider encounter.vessel as a candidate.
        ev2 = enc.get("vessel")
        if isinstance(ev2, dict) and ev2 not in candidates:
            candidates.append(ev2)

    direct = event.get("encountered_vessel") or event.get("encounteredVessel")
    if isinstance(direct, dict):
        candidates.append(direct)

    related = event.get("relatedVessels") or event.get("related_vessels")
    if isinstance(related, list):
        for r in related:
            if isinstance(r, dict):
                candidates.append(r)

    for cand in candidates:
        name = cand.get("name") or cand.get("shipname") or cand.get("ship_name")
        vid = cand.get("id") or cand.get("vesselId") or cand.get("vessel_id")
        ssvid = cand.get("ssvid") or cand.get("mmsi")
        imo = cand.get("imo")
        flag = cand.get("flag")
        if name or vid or ssvid or imo:
            return {
                "name": str(name) if name else None,
                "id": str(vid) if vid else None,
                "ssvid": str(ssvid) if ssvid else None,
                "imo": str(imo) if imo else None,
                "flag": str(flag) if flag else None,
            }
    return None


def match_reefer(
    counterparty: dict[str, Any] | None,
    reefers: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """Try to match a counterparty against the curated reefer list.

    Match precedence: IMO → name (case-insensitive). Returns the matched
    reefer record augmented with ``matched_field`` so callers can show the
    user *why* the match fired.
    """
    if not counterparty or not reefers:
        return None
    cp_imo = _norm(counterparty.get("imo"))
    cp_name = _norm(counterparty.get("name"))
    for r in reefers:
        if cp_imo and cp_imo == _norm(r.get("imo")):
            return {**r, "matched_field": "imo", "matched_value": counterparty.get("imo")}
    for r in reefers:
        if cp_name and cp_name == _norm(r.get("name")):
            return {**r, "matched_field": "name", "matched_value": counterparty.get("name")}
    return None


def extract_encounter_counterparties(
    encounter_events: list[dict[str, Any]],
    reefers: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """For each encounter event, attach counterparty + reefer-watch hit.

    Returns one dict per encounter, in the order received, so the UI can
    render the timeline in temporal sequence::

        {
          "start": ..., "end": ..., "lat": ..., "lon": ...,
          "counterparty": {...} | None,
          "reefer_match": {...} | None,
        }

    A ``reefer_match`` field is only present when the curated watchlist
    matches; the dashboard treats those entries as high-confidence
    transshipment evidence.
    """
    reefers = reefers or []
    out: list[dict[str, Any]] = []
    for ev in encounter_events:
        cp = extract_counterparty(ev)
        match = match_reefer(cp, reefers)
        pos = ev.get("position") or {}
        out.append({
            "start": ev.get("start"),
            "end": ev.get("end"),
            "lat": pos.get("lat") if isinstance(pos, dict) else None,
            "lon": pos.get("lon") if isinstance(pos, dict) else None,
            "counterparty": cp,
            "reefer_match": match,
        })
    return out


def reefer_hit_count(extracted: list[dict[str, Any]]) -> int:
    """How many encounters resolved to a watchlisted reefer?"""
    return sum(1 for e in extracted if e.get("reefer_match"))
