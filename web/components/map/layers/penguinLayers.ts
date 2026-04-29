/**
 * Penguin foraging-buffer + colony layers (D1 MPA campaign overlay). Ported
 * from frontend/app.js:323-347 and 362-382.
 *
 * Two outline layers (campaign / other tier) so each can carry a static
 * dasharray — see zonesLayers.ts for the same MapLibre 4.x constraint.
 *
 * Assumes the shared `zones` source has been added (see addZoneSource in
 * zonesLayers.ts).
 */

import type { Map } from "maplibre-gl";

export const PENGUIN_LAYER_IDS = [
  "penguin-buffer-fill",
  "penguin-buffer-outline",
  "penguin-buffer-outline-other",
  "penguin-colony-dot",
  "penguin-colony-label",
] as const;

export function addPenguinLayers(map: Map): void {
  if (map.getLayer("penguin-buffer-fill")) return;

  map.addLayer({
    id: "penguin-buffer-fill",
    type: "fill",
    source: "zones",
    filter: ["==", ["get", "category"], "penguin_buffer"],
    paint: {
      "fill-color": "#22d3ee",
      "fill-opacity": ["case", ["==", ["get", "tier"], "campaign"], 0.18, 0.08],
    },
  });

  map.addLayer({
    id: "penguin-buffer-outline",
    type: "line",
    source: "zones",
    filter: ["all",
      ["==", ["get", "category"], "penguin_buffer"],
      ["==", ["get", "tier"], "campaign"],
    ],
    paint: { "line-color": "#22d3ee", "line-width": 1.4, "line-dasharray": [1] },
  });

  map.addLayer({
    id: "penguin-buffer-outline-other",
    type: "line",
    source: "zones",
    filter: ["all",
      ["==", ["get", "category"], "penguin_buffer"],
      ["!=", ["get", "tier"], "campaign"],
    ],
    paint: { "line-color": "#22d3ee", "line-width": 0.8, "line-dasharray": [4, 3] },
  });

  map.addLayer({
    id: "penguin-colony-dot",
    type: "circle",
    source: "zones",
    filter: ["==", ["get", "category"], "penguin_colony"],
    paint: {
      "circle-radius": 4,
      "circle-color": "#22d3ee",
      "circle-stroke-color": "#0b0e13",
      "circle-stroke-width": 1.5,
    },
  });

  map.addLayer({
    id: "penguin-colony-label",
    type: "symbol",
    source: "zones",
    filter: ["==", ["get", "category"], "penguin_colony"],
    layout: {
      "text-field": ["get", "name"],
      "text-size": 10,
      "text-offset": [0, 1.0],
      "text-anchor": "top",
    },
    paint: { "text-color": "#bae6fd", "text-halo-color": "#0b0e13", "text-halo-width": 1.5 },
  });
}

export function setPenguinVisibility(map: Map, visible: boolean): void {
  const vis = visible ? "visible" : "none";
  for (const id of PENGUIN_LAYER_IDS) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", vis);
  }
}
