/**
 * Lat/lon graticule. Ported from frontend/app.js:206-229.
 * One LineString per meridian (every 10°) and parallel (every 5°),
 * sampled densely enough that great-circle projection still looks straight.
 */

import type { Map } from "maplibre-gl";

type GraticuleFeature = {
  type: "Feature";
  properties: { kind: "meridian" | "parallel"; value: number };
  geometry: { type: "LineString"; coordinates: [number, number][] };
};

type GraticuleFC = {
  type: "FeatureCollection";
  features: GraticuleFeature[];
};

export function buildGraticule(stepLat = 5, stepLon = 10): GraticuleFC {
  const features: GraticuleFeature[] = [];
  for (let lon = -180; lon <= 180; lon += stepLon) {
    features.push({
      type: "Feature",
      properties: { kind: "meridian", value: lon },
      geometry: {
        type: "LineString",
        coordinates: Array.from({ length: 73 }, (_, i) => [lon, -90 + i * 2.5] as [number, number]),
      },
    });
  }
  for (let lat = -85; lat <= 85; lat += stepLat) {
    features.push({
      type: "Feature",
      properties: { kind: "parallel", value: lat },
      geometry: {
        type: "LineString",
        coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat] as [number, number]),
      },
    });
  }
  return { type: "FeatureCollection", features };
}

export function addGraticuleLayer(map: Map, visible: boolean): void {
  if (!map.getSource("graticule")) {
    map.addSource("graticule", { type: "geojson", data: buildGraticule() });
  }
  if (!map.getLayer("graticule-line")) {
    map.addLayer({
      id: "graticule-line",
      type: "line",
      source: "graticule",
      layout: { visibility: visible ? "visible" : "none" },
      paint: { "line-color": "#7c8aa0", "line-opacity": 0.35, "line-width": 0.6 },
    });
  }
}

export function setGraticuleVisibility(map: Map, visible: boolean): void {
  if (map.getLayer("graticule-line")) {
    map.setLayoutProperty("graticule-line", "visibility", visible ? "visible" : "none");
  }
}
