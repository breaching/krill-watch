"""Refresh maritime-zone polygons from Marine Regions WFS.

Marine Regions (https://www.marineregions.org/) is a free + open public-data
project that publishes the World EEZ shapefile (v12, 2024) under CC-BY 4.0.
Their WFS endpoint at ``geo.vliz.be`` accepts CQL filters by country code
and returns GeoJSON directly, so we don't have to ship the full 750-MB
World EEZ archive in the repo.

This script is **opt-in** — committed polygons in ``config/maritime_zones/``
are bbox approximations sufficient for the OSINT scorer's "is the vessel
inside the broad EEZ envelope?" question. Run this script when:

* a new West African EEZ joins the watch list
* the Marine Regions team publishes a v13 update with revised boundaries
* an investigation needs higher-fidelity polygons for cartographic display

Usage::

    python scripts/fetch_marine_regions.py --country SEN
    python scripts/fetch_marine_regions.py --all

The script writes back to ``config/maritime_zones/eez_<country>.geojson``
with the metadata block intact and a fresh ``fetched_at`` date.
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
from datetime import date
from pathlib import Path
from typing import Any

import httpx

logger = logging.getLogger(__name__)

# Marine Regions WFS — public, no auth required.
MR_WFS_BASE = "https://geo.vliz.be/geoserver/MarineRegions/wfs"

# Currently-tracked West African EEZs. Each entry: ISO-3, friendly name,
# campaign tag, output filename. ``mrgid`` lets us filter the WFS query
# without scraping the full feature collection. MRGIDs are stable across
# Marine Regions versions.
TRACKED_EEZ = {
    "SEN": {
        "name": "Senegal — Exclusive Economic Zone",
        "mrgid": 8388,
        "campaign": "west-africa",
        "out": "eez_senegal.geojson",
    },
    "MRT": {
        "name": "Mauritania — Exclusive Economic Zone",
        "mrgid": 8385,
        "campaign": "west-africa",
        "out": "eez_mauritania.geojson",
    },
    "GIN": {
        "name": "Guinea — Exclusive Economic Zone",
        "mrgid": 8395,
        "campaign": "west-africa",
        "out": "eez_guinea.geojson",
    },
}


def fetch_eez(mrgid: int, *, timeout: float = 30.0) -> dict[str, Any] | None:
    """Fetch one EEZ feature from Marine Regions WFS.

    Returns the GeoJSON FeatureCollection on success, ``None`` on any
    failure mode. The script is best-effort: if the upstream is down or
    rate-limits us, the existing committed polygons stay in place.
    """
    params = {
        "service": "WFS",
        "version": "2.0.0",
        "request": "GetFeature",
        "typeNames": "MarineRegions:eez",
        "outputFormat": "application/json",
        "cql_filter": f"mrgid={mrgid}",
        "srsName": "EPSG:4326",
    }
    try:
        response = httpx.get(MR_WFS_BASE, params=params, timeout=timeout)
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("marine-regions: fetch failed for mrgid=%s: %s", mrgid, exc)
        return None


def to_krill_watch_geojson(
    iso3: str,
    spec: dict[str, Any],
    fc: dict[str, Any],
) -> dict[str, Any]:
    """Adapt the Marine Regions response into our zone-index schema.

    We keep our own ``properties`` block (id, category, campaign,
    fidelity) instead of the upstream Marine Regions properties so the
    ZoneIndex consumer code does not need to know about MR-specific keys.
    """
    features: list[dict[str, Any]] = []
    for feat in fc.get("features", []):
        geometry = feat.get("geometry")
        if not geometry:
            continue
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "id": f"EEZ-{iso3}",
                    "name": spec["name"],
                    "category": "eez_west_africa",
                    "country_iso3": iso3,
                    "campaign": spec["campaign"],
                    "fidelity": "marine-regions-v12",
                    "mrgid": spec["mrgid"],
                },
                "geometry": geometry,
            }
        )
    return {
        "type": "FeatureCollection",
        "metadata": {
            "source": "Marine Regions — World EEZ v12 (https://www.marineregions.org/)",
            "license": "CC-BY 4.0",
            "fetched_at": date.today().isoformat(),
            "note": "Fetched via WFS; high-fidelity coastline-following polygon.",
        },
        "features": features,
    }


def write_zone_file(out_dir: Path, filename: str, data: dict[str, Any]) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / filename
    tmp = path.with_suffix(".tmp")
    with tmp.open("w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
    tmp.replace(path)
    logger.info("wrote %s (%d features)", path, len(data.get("features") or []))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--country",
        action="append",
        choices=sorted(TRACKED_EEZ),
        help="ISO-3 of the EEZ to refresh (repeat for multiple).",
    )
    parser.add_argument("--all", action="store_true", help="Refresh all tracked EEZs.")
    parser.add_argument(
        "--out-dir",
        default="config/maritime_zones",
        help="Output directory (default: config/maritime_zones).",
    )
    args = parser.parse_args()

    if not args.country and not args.all:
        parser.error("supply --country <ISO3> or --all")

    iso3_list = list(TRACKED_EEZ) if args.all else (args.country or [])
    out_dir = Path(args.out_dir)

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    failures = 0
    for iso3 in iso3_list:
        spec = TRACKED_EEZ[iso3]
        logger.info("fetching %s (mrgid=%s)…", iso3, spec["mrgid"])
        fc = fetch_eez(spec["mrgid"])
        if fc is None:
            logger.warning(
                "%s: Marine Regions fetch failed — keeping existing committed polygon",
                iso3,
            )
            failures += 1
            continue
        adapted = to_krill_watch_geojson(iso3, spec, fc)
        if not adapted["features"]:
            logger.warning("%s: response had no usable features — skipping", iso3)
            failures += 1
            continue
        write_zone_file(out_dir, spec["out"], adapted)

    if failures:
        logger.warning("done with %d failure(s)", failures)
        return 1
    logger.info("done — all zones refreshed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
