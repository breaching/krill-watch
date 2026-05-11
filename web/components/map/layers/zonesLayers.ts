/**
 * CCAMLR zone layers - fill + per-category outlines + labels. Ported from
 * frontend/app.js:254-322 and 348-361.
 *
 * MapLibre 4.x rejects data expressions on `line-dasharray`, which is why a
 * single zone-outline layer is split into one layer per category (each
 * carrying a static dasharray). Same constraint drives penguinLayers.ts.
 */

import type { Map } from "maplibre-gl";

export const ZONE_LAYER_IDS = [
  "zone-fill",
  "zone-outline",
  "zone-outline-buffer",
  "zone-outline-subarea",
  "zone-outline-other",
  "zone-outline-mpa-galapagos",
  "zone-outline-iwc-sanctuary",
  "zone-outline-eez-west-africa",
  "zone-label",
] as const;

export function addZoneSource(map: Map, initial?: unknown): void {
  if (map.getSource("zones")) return;
  map.addSource("zones", {
    type: "geojson",
    data: (initial as never) ?? { type: "FeatureCollection", features: [] },
  });
}

export function addZoneLayers(map: Map): void {
  if (map.getLayer("zone-fill")) return;

  map.addLayer({
    id: "zone-fill",
    type: "fill",
    source: "zones",
    filter: ["all",
      ["==", ["geometry-type"], "Polygon"],
      ["!=", ["get", "category"], "penguin_buffer"],
    ],
    paint: {
      // Per-category fill colour. Sprint 2 of the API push added the
      // maritime-zones extensions (Galápagos GMR, IWC sanctuary, West
      // Africa EEZ); we colour-match them to the campaign palette so the
      // four CPWF campaigns stay visually distinct on the live map.
      "fill-color": ["match", ["get", "category"],
        "mpa", "#ff3860",
        "buffer_zone", "#ffb020",
        "fishery_subarea", "#3b82f6",
        "convention_area", "#1e293b",
        "mpa_galapagos", "#f5b042",
        "iwc_sanctuary", "#ff3b6b",
        "eez_west_africa", "#5ec8ff",
        "#666",
      ],
      "fill-opacity": ["match", ["get", "category"],
        "mpa", 0.18,
        "buffer_zone", 0.15,
        "fishery_subarea", 0.06,
        "convention_area", 0.02,
        "mpa_galapagos", 0.18,
        "iwc_sanctuary", 0.10,
        "eez_west_africa", 0.10,
        0.10,
      ],
    },
  });

  // Outline layers for each new category - splitting per-category lets us
  // keep distinct dasharray / line-width without violating MapLibre 4.x's
  // ban on data expressions for `line-dasharray`.
  map.addLayer({
    id: "zone-outline-mpa-galapagos",
    type: "line",
    source: "zones",
    filter: ["all",
      ["==", ["geometry-type"], "Polygon"],
      ["==", ["get", "category"], "mpa_galapagos"],
    ],
    paint: { "line-color": "#f5b042", "line-width": 1.4, "line-dasharray": [1] },
  });

  map.addLayer({
    id: "zone-outline-iwc-sanctuary",
    type: "line",
    source: "zones",
    filter: ["all",
      ["==", ["geometry-type"], "Polygon"],
      ["==", ["get", "category"], "iwc_sanctuary"],
    ],
    paint: { "line-color": "#ff3b6b", "line-width": 1.0, "line-dasharray": [4, 2] },
  });

  map.addLayer({
    id: "zone-outline-eez-west-africa",
    type: "line",
    source: "zones",
    filter: ["all",
      ["==", ["geometry-type"], "Polygon"],
      ["==", ["get", "category"], "eez_west_africa"],
    ],
    paint: { "line-color": "#5ec8ff", "line-width": 1.2, "line-dasharray": [3, 2] },
  });

  map.addLayer({
    id: "zone-outline",
    type: "line",
    source: "zones",
    filter: ["all",
      ["==", ["geometry-type"], "Polygon"],
      ["==", ["get", "category"], "mpa"],
    ],
    paint: { "line-color": "#ff3860", "line-width": 1.6, "line-dasharray": [1] },
  });

  map.addLayer({
    id: "zone-outline-buffer",
    type: "line",
    source: "zones",
    filter: ["all",
      ["==", ["geometry-type"], "Polygon"],
      ["==", ["get", "category"], "buffer_zone"],
    ],
    paint: { "line-color": "#ffb020", "line-width": 1.0, "line-dasharray": [3, 2] },
  });

  map.addLayer({
    id: "zone-outline-subarea",
    type: "line",
    source: "zones",
    filter: ["all",
      ["==", ["geometry-type"], "Polygon"],
      ["==", ["get", "category"], "fishery_subarea"],
    ],
    paint: { "line-color": "#3b82f6", "line-width": 1.0, "line-dasharray": [2, 2] },
  });

  map.addLayer({
    id: "zone-outline-other",
    type: "line",
    source: "zones",
    filter: ["all",
      ["==", ["geometry-type"], "Polygon"],
      ["!=", ["get", "category"], "mpa"],
      ["!=", ["get", "category"], "buffer_zone"],
      ["!=", ["get", "category"], "fishery_subarea"],
      ["!=", ["get", "category"], "penguin_buffer"],
      // Maritime-zones extension: each has its own dedicated outline
      // layer above with a campaign-specific dasharray + colour, so
      // exclude them from the catch-all here.
      ["!=", ["get", "category"], "mpa_galapagos"],
      ["!=", ["get", "category"], "iwc_sanctuary"],
      ["!=", ["get", "category"], "eez_west_africa"],
    ],
    paint: {
      "line-color": ["match", ["get", "category"], "convention_area", "#475569", "#888"],
      "line-width": 0.8,
      "line-dasharray": [2, 2],
    },
  });

  map.addLayer({
    id: "zone-label",
    type: "symbol",
    source: "zones",
    filter: ["all",
      ["==", ["geometry-type"], "Polygon"],
      ["!=", ["get", "category"], "convention_area"],
      ["!=", ["get", "category"], "penguin_buffer"],
    ],
    layout: {
      "text-field": ["get", "name"],
      "text-size": 11,
      "text-offset": [0, 0.5],
    },
    paint: { "text-color": "#cfd6e0", "text-halo-color": "#0b0e13", "text-halo-width": 1.5 },
  });
}

export function setZonesVisibility(map: Map, visible: boolean): void {
  const vis = visible ? "visible" : "none";
  for (const id of ZONE_LAYER_IDS) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis);
  }
}

export function setZonesData(map: Map, data: unknown): void {
  const src = map.getSource("zones") as { setData?: (d: unknown) => void } | undefined;
  src?.setData?.(data);
}
