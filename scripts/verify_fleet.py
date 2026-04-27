"""Cross-check the krill_fleet.json identifiers against GFW vessel-identity dataset.

For each vessel:
  1. Search GFW by name (free-text query).
  2. Compare top hits' IMO / MMSI / flag with what we have on file.
  3. Print a verdict line: MATCH / MISMATCH / NO_HIT.

Run with:
    python -m scripts.verify_fleet
"""
from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

from src.gfw_client import GFWClient
from src.vessel_db import load_fleet

logging.basicConfig(level=logging.WARNING)


async def search_by_name(client: GFWClient, name: str) -> list[dict[str, Any]]:
    """Search GFW by free-text name; return flattened selfReportedInfo list."""
    params = {
        "datasets[0]": "public-global-vessel-identity:latest",
        "query": name,
        "limit": 10,
    }
    body = await client._get("/vessels/search", params)  # noqa: SLF001 - reusing cache
    out: list[dict[str, Any]] = []
    for ent in body.get("entries", []):
        for sri in ent.get("selfReportedInfo") or []:
            out.append(
                {
                    "id": sri.get("id"),
                    "name": sri.get("shipname"),
                    "imo": sri.get("imo"),
                    "mmsi": sri.get("ssvid"),
                    "flag": sri.get("flag"),
                    "match": sri.get("matchFields"),
                    "from": sri.get("transmissionDateFrom"),
                    "to": sri.get("transmissionDateTo"),
                }
            )
    return out


async def main() -> None:
    load_dotenv()
    fleet = load_fleet()
    print(f"\nVerifying {len(fleet.vessels)} fleet entries against GFW vessel-identity\n")
    print(f"{'Vessel':<22}{'Verdict':<14}{'GFW IMO':<10} {'GFW MMSI':<11} {'GFW flag':<6}  Note")
    print("-" * 100)

    async with GFWClient() as client:
        for v in fleet.vessels:
            try:
                hits = await search_by_name(client, v.name)
            except Exception as exc:  # noqa: BLE001
                print(f"{v.name:<22}ERROR        {exc}")
                continue

            # Drop NO_MATCH and exact-name only
            target = v.name.strip().upper()
            named = [h for h in hits if h["match"] != "NO_MATCH" and (h.get("name") or "").upper() == target]
            partial = [h for h in hits if h["match"] != "NO_MATCH" and target in (h.get("name") or "").upper()]
            best = named[0] if named else (partial[0] if partial else None)

            if not best:
                verdict = "NO_HIT" if not hits else "FUZZY"
                print(f"{v.name:<22}{verdict:<14}{'-':<10} {'-':<11} {'-':<6}  ({len(hits)} fuzzy hits)")
                continue

            gfw_imo = best.get("imo") or "-"
            gfw_mmsi = best.get("mmsi") or "-"
            note_bits = []
            if v.imo and best.get("imo") and v.imo != best.get("imo"):
                note_bits.append(f"IMO mismatch ours={v.imo}")
            if v.mmsi and best.get("mmsi") and v.mmsi != best.get("mmsi"):
                note_bits.append(f"MMSI mismatch ours={v.mmsi}")
            if not v.imo and best.get("imo"):
                note_bits.append("IMO missing in fleet")
            if not v.mmsi and best.get("mmsi"):
                note_bits.append("MMSI missing in fleet")

            verdict = "MATCH" if not note_bits else "MISMATCH"
            print(f"{v.name:<22}{verdict:<14}{gfw_imo:<10} {gfw_mmsi:<11} {best.get('flag') or '-':<6}  {'; '.join(note_bits) or 'ok'}")


if __name__ == "__main__":
    asyncio.run(main())
