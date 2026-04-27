"""Generate ``config/ccamlr_areas.geojson`` from authoritative coordinates.

Why a generator script (instead of editing the JSON by hand)?

* Penguin colonies and buffer zones are circular by nature; writing 16-vertex
  octagonal polygons by hand is error-prone.
* CCAMLR Subarea boundaries follow tidy lat/lon bands — the script makes the
  source of truth obvious (one line per area) instead of buried in a 200-line
  geojson.

Run with:

    python -m scripts.build_zones

It overwrites ``config/ccamlr_areas.geojson``. The output remains a
hand-checkable GeoJSON FeatureCollection — not a binary blob.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

OUT = Path("config/ccamlr_areas.geojson")
COLONIES_IN = Path("config/penguin_colonies.json")

# ---------------------------------------------------------------------------
# CCAMLR Statistical Areas (Subareas 48.1 – 48.4)
#
# Coordinates approximate the boundaries published by CCAMLR. They are
# expressed as simple lat/lon rectangles bounded by parallels and meridians,
# which is how the official areas are defined in CM 21-03 (Annex 21-03/A).
#
# References:
#   * https://www.ccamlr.org/en/data/statistical-areas-subareas-and-divisions
#   * CCAMLR Conservation Measure 51-07 (2024)
# ---------------------------------------------------------------------------

SUBAREAS = [
    # name, id, west, east, south, north, description
    ("CCAMLR Subarea 48.1", "48.1", -70.0, -50.0, -80.0, -60.0,
     "Antarctic Peninsula — primary krill fishery zone"),
    ("CCAMLR Subarea 48.2", "48.2", -50.0, -30.0, -65.0, -55.0,
     "South Orkney Islands"),
    ("CCAMLR Subarea 48.3", "48.3", -50.0, -20.0, -60.0, -50.0,
     "South Georgia / Shag Rocks"),
    ("CCAMLR Subarea 48.4", "48.4", -30.0, -20.0, -60.0, -55.0,
     "South Sandwich Islands"),
]

# South Orkney Islands Southern Shelf MPA (CM 91-03).
# Coordinates derived from the conservation measure annex; closes the
# polygon along the 1000m isobath in real life — here we use a clean polygon.
SOISS_MPA = [
    [-44.50, -59.50],
    [-39.30, -59.50],
    [-39.30, -61.30],
    [-46.00, -61.30],
    [-46.00, -60.00],
    [-44.50, -60.00],
    [-44.50, -59.50],
]

# CCAMLR Convention Area bounding parallel (50°S south, all longitudes).
# Used as the broadest envelope for "where Antarctic conservation rules apply".
CONVENTION_AREA = [
    [-180.0, -50.0],
    [180.0, -50.0],
    [180.0, -78.0],
    [-180.0, -78.0],
    [-180.0, -50.0],
]

# ---------------------------------------------------------------------------
# Major Antarctic Peninsula penguin colonies (Adélie + Gentoo dominant).
# Coordinates from public scientific surveys; buffer radius is the
# heightened-monitoring zone we want to alert on, not the colony footprint.
# ---------------------------------------------------------------------------

PENGUIN_COLONIES = [
    # name, lat, lon, buffer_km, species
    ("Hope Bay (Esperanza)", -63.40, -56.99, 8.0, "Adélie"),
    ("Brown Bluff", -63.55, -56.87, 5.0, "Adélie"),
    ("Paulet Island", -63.58, -55.78, 6.0, "Adélie"),
    ("Petermann Island", -65.17, -64.13, 5.0, "Adélie+Gentoo"),
    ("Anvers / Palmer", -64.77, -64.05, 8.0, "Adélie+Gentoo"),
    ("Cuverville Island", -64.68, -62.62, 5.0, "Gentoo"),
    ("Half Moon Island", -62.59, -59.92, 5.0, "Chinstrap"),
    ("Aitcho Islands", -62.40, -59.75, 5.0, "Chinstrap+Gentoo"),
]


def buffer_polygon(lat: float, lon: float, radius_km: float, sides: int = 16) -> list[list[float]]:
    """Build a regular polygon approximating a circular buffer.

    Uses spherical-Earth math accurate enough at Antarctic latitudes for
    the conservation-monitoring use case (sub-kilometre error).
    """
    earth_r_km = 6371.0
    coords: list[list[float]] = []
    for i in range(sides):
        bearing = (2 * math.pi * i) / sides
        dlat = (radius_km / earth_r_km) * math.cos(bearing)
        dlon = (radius_km / earth_r_km) * math.sin(bearing) / math.cos(math.radians(lat))
        coords.append([
            round(lon + math.degrees(dlon), 4),
            round(lat + math.degrees(dlat), 4),
        ])
    coords.append(coords[0])  # close ring
    return coords


def rect(west: float, east: float, south: float, north: float) -> list[list[float]]:
    """Return a closed rectangular ring [lon, lat] in WGS84."""
    return [
        [west, north],
        [east, north],
        [east, south],
        [west, south],
        [west, north],
    ]


def feature(geom_coords: list[list[float]], **props) -> dict:
    return {
        "type": "Feature",
        "properties": props,
        "geometry": {"type": "Polygon", "coordinates": [geom_coords]},
    }


def point_feature(lon: float, lat: float, **props) -> dict:
    return {
        "type": "Feature",
        "properties": props,
        "geometry": {"type": "Point", "coordinates": [round(lon, 4), round(lat, 4)]},
    }


def _slugify(value: str) -> str:
    out = []
    for ch in value.upper():
        if ch.isalnum():
            out.append(ch)
        elif ch in (" ", "-", "/", "(", ")"):
            out.append("_")
    return "".join(out).strip("_")


def load_d1mpa_colonies() -> tuple[list[dict], dict]:
    """Load the priority D1MPA colonies referenced by the campaign."""
    if not COLONIES_IN.exists():
        return [], {}
    with COLONIES_IN.open(encoding="utf-8") as fh:
        data = json.load(fh)
    return list(data.get("colonies", [])), dict(data.get("metadata", {}))


def build() -> dict:
    features: list[dict] = []

    features.append(feature(
        CONVENTION_AREA,
        id="CCAMLR-AREA",
        name="CCAMLR Convention Area",
        description="Antarctic waters south of 50°S — area of CCAMLR jurisdiction.",
        category="convention_area",
    ))

    for name, sid, w, e, s, n, desc in SUBAREAS:
        features.append(feature(
            rect(w, e, s, n),
            id=sid,
            name=name,
            description=desc,
            category="fishery_subarea",
        ))

    features.append(feature(
        SOISS_MPA,
        id="MPA-SOISS",
        name="South Orkney Islands Southern Shelf MPA",
        description="First high-seas Antarctic MPA (CCAMLR CM 91-03, 2009). No fishing.",
        category="mpa",
        legal_basis="CCAMLR CM 91-03",
    ))

    for name, lat, lon, radius, species in PENGUIN_COLONIES:
        features.append(feature(
            buffer_polygon(lat, lon, radius),
            id=f"BUFFER-{name.upper().replace(' ', '_').replace('(', '').replace(')', '').replace('/', '_')}",
            name=f"Penguin buffer · {name}",
            description=f"{radius} km heightened-monitoring buffer around {name} ({species}).",
            category="buffer_zone",
            colony=name,
            species=species,
            radius_km=radius,
        ))

    # ----- D1MPA priority colonies (30 km campaign ring + 40 km legal buffer) ---
    colonies, meta = load_d1mpa_colonies()
    inner_km = float(meta.get("campaign_radius_km", 30))
    outer_km = float(meta.get("outer_radius_km", 40))
    for col in colonies:
        cid = col["id"]
        cname = col["name"]
        clat = float(col["lat"])
        clon = float(col["lon"])
        species = col.get("species", [])
        species_label = "+".join(s.title() for s in species) if species else "Pygoscelis"
        notes = col.get("notes", "")
        subarea = col.get("subarea", "")

        features.append(point_feature(
            clon, clat,
            id=f"COLONY-{_slugify(cid)}",
            name=cname,
            description=f"Priority D1MPA colony ({species_label}). {notes}",
            category="penguin_colony",
            colony=cname,
            species=species,
            subarea=subarea,
        ))

        features.append(feature(
            buffer_polygon(clat, clon, inner_km),
            id=f"D1MPA-{_slugify(cid)}-{int(inner_km)}KM",
            name=f"D1MPA campaign ring · {cname}",
            description=(
                f"{int(inner_km)} km precautionary monitoring ring around {cname}. "
                "Cited in the ASOC D1MPA proposal (CCAMLR-44) as the heightened-attention "
                "distance during chick-rearing. Not legally binding — surfaced for "
                "narrative parity with the campaign."
            ),
            category="penguin_buffer",
            colony=cname,
            species=species,
            subarea=subarea,
            radius_km=inner_km,
            tier="campaign",
            legal_basis="ASOC D1MPA proposal (blocked since 2018)",
        ))

        features.append(feature(
            buffer_polygon(clat, clon, outer_km),
            id=f"D1MPA-{_slugify(cid)}-{int(outer_km)}KM",
            name=f"D1MPA legal buffer · {cname}",
            description=(
                f"{int(outer_km)} km buffer matching the legal MPA distance proposed in "
                f"the D1MPA package. Surrounds the {int(inner_km)} km campaign ring."
            ),
            category="penguin_buffer",
            colony=cname,
            species=species,
            subarea=subarea,
            radius_km=outer_km,
            tier="legal",
            legal_basis="ASOC D1MPA proposal (blocked since 2018)",
        ))

    return {
        "type": "FeatureCollection",
        "metadata": {
            "generator": "scripts/build_zones.py",
            "source": "Hand-curated from CCAMLR Conservation Measures and public colony surveys.",
            "warning": "These polygons are simplified envelopes intended for monitoring. For legal or scientific use, source the official shapefiles from data.ccamlr.org.",
            "license": "CC0 — coordinates from public conservation measures.",
        },
        "features": features,
    }


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", encoding="utf-8") as fh:
        json.dump(build(), fh, ensure_ascii=False, indent=2)
    print(f"wrote {OUT} with {len(build()['features'])} features")


if __name__ == "__main__":
    main()
