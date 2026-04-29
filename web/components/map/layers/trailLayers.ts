// Adds + drives the historical trail layers on a MapLibre map. Stays
// import-only — no React, no fetch, no global state — so VesselTrail (the
// React wrapper) can mount/unmount without leaking sources between
// remounts.

import type { Map as MaplibreMap } from "maplibre-gl";
import type { VesselHistory } from "@/lib/trail-types";
import {
  EMPTY_EVENTS_FC,
  EMPTY_FC,
  positionsToEventMarkers,
  positionsToTrailGeoJSON,
} from "@/lib/trail-coloring";
import { severityHex } from "@/lib/tokens";

const SOURCE_TRAIL = "vessel-trail";
const SOURCE_EVENTS = "vessel-trail-events";
const LAYER_LINE = "vessel-trail-line";
const LAYER_CURRENT = "vessel-trail-current";
const LAYER_EVENT_MARKERS = "vessel-trail-event-markers";

const SEVERITY_COLOR_EXPR: unknown[] = [
  "match",
  ["get", "severity"],
  "CRITICAL",
  severityHex.CRITICAL,
  "SUSPICIOUS",
  severityHex.SUSPICIOUS,
  "WATCH",
  severityHex.WATCH,
  "CPWF",
  severityHex.CPWF,
  "NORMAL",
  severityHex.NORMAL,
  severityHex.UNKNOWN,
];

export function addTrailLayers(map: MaplibreMap): void {
  if (!map.getSource(SOURCE_TRAIL)) {
    map.addSource(SOURCE_TRAIL, {
      type: "geojson",
      data: EMPTY_FC as unknown as GeoJSON.FeatureCollection,
    });
  }
  if (!map.getSource(SOURCE_EVENTS)) {
    map.addSource(SOURCE_EVENTS, {
      type: "geojson",
      data: EMPTY_EVENTS_FC as unknown as GeoJSON.FeatureCollection,
    });
  }

  if (!map.getLayer(LAYER_LINE)) {
    map.addLayer({
      id: LAYER_LINE,
      type: "line",
      source: SOURCE_TRAIL,
      filter: ["==", ["geometry-type"], "LineString"],
      paint: {
        "line-color": SEVERITY_COLOR_EXPR as never,
        "line-width": 3,
        "line-opacity": 0.85,
      },
      layout: { "line-cap": "round", "line-join": "round" },
    });
  }

  if (!map.getLayer(LAYER_CURRENT)) {
    map.addLayer({
      id: LAYER_CURRENT,
      type: "circle",
      source: SOURCE_TRAIL,
      filter: ["all", ["==", ["geometry-type"], "Point"], ["==", ["get", "isCurrent"], true]],
      paint: {
        "circle-radius": 8,
        "circle-color": SEVERITY_COLOR_EXPR as never,
        "circle-stroke-width": 2,
        "circle-stroke-color": "#ffffff",
      },
    });
  }

  if (!map.getLayer(LAYER_EVENT_MARKERS)) {
    map.addLayer({
      id: LAYER_EVENT_MARKERS,
      type: "circle",
      source: SOURCE_EVENTS,
      paint: {
        "circle-radius": 5,
        "circle-color": "#ffffff",
        "circle-stroke-width": 2,
        "circle-stroke-color": [
          "match",
          ["get", "severity"],
          "CRITICAL",
          severityHex.CRITICAL,
          "SUSPICIOUS",
          severityHex.SUSPICIOUS,
          "WATCH",
          severityHex.WATCH,
          "CPWF",
          severityHex.CPWF,
          "#cfd6e0",
        ],
      },
    });
  }
}

export function setTrailData(map: MaplibreMap, history: VesselHistory | null): void {
  const trailFc = history
    ? positionsToTrailGeoJSON(history.positions)
    : EMPTY_FC;
  const eventsFc = history
    ? positionsToEventMarkers(history.events, history.positions)
    : EMPTY_EVENTS_FC;

  const trailSrc = map.getSource(SOURCE_TRAIL) as
    | { setData: (d: unknown) => void }
    | undefined;
  trailSrc?.setData(trailFc);

  const eventsSrc = map.getSource(SOURCE_EVENTS) as
    | { setData: (d: unknown) => void }
    | undefined;
  eventsSrc?.setData(eventsFc);
}

export function setTrailVisibility(map: MaplibreMap, visible: boolean): void {
  const layers = [LAYER_LINE, LAYER_CURRENT, LAYER_EVENT_MARKERS];
  for (const id of layers) {
    if (!map.getLayer(id)) continue;
    map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
  }
}

export function removeTrailLayers(map: MaplibreMap): void {
  for (const id of [LAYER_LINE, LAYER_CURRENT, LAYER_EVENT_MARKERS]) {
    if (map.getLayer(id)) map.removeLayer(id);
  }
  for (const id of [SOURCE_TRAIL, SOURCE_EVENTS]) {
    if (map.getSource(id)) map.removeSource(id);
  }
}
