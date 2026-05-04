// URL <-> cockpit state for /live. Pure functions — no React, no DOM.
// URL params:
//   v        = selected vessel slug
//   q        = search text
//   bucket   = all | at-risk | live | in-mpa
//   layers   = comma-separated list of visible map layers
//              (graticule, zones, d1mpa, tracks24h, labels, firms, nasa)
//   nasaO    = NASA-overlay opacity (0..1, default 0.6 — omitted at default)
// Anything missing falls back to DEFAULT_LIVE_STATE.

import type { FleetBucket, FleetFilter } from "@/lib/fleet-filtering";

export type LayerKey =
  | "graticule"
  | "zones"
  | "d1mpa"
  | "tracks24h"
  | "labels"
  | "firms"
  | "nasa";

export const DEFAULT_NASA_OPACITY = 0.6;

export type LayerVisibility = Record<LayerKey, boolean>;

export type LiveState = {
  selectedSlug: string | null;
  filter: FleetFilter;
  layers: LayerVisibility;
  nasaOpacity: number;
};

const ALL_LAYERS: LayerKey[] = [
  "graticule",
  "zones",
  "d1mpa",
  "tracks24h",
  "labels",
  "firms",
  "nasa",
];

const VALID_BUCKETS: ReadonlySet<string> = new Set([
  "all",
  "at-risk",
  "live",
  "in-mpa",
]);

export const DEFAULT_LAYER_VISIBILITY: LayerVisibility = {
  graticule: true,
  zones: true,
  d1mpa: true,
  tracks24h: false,
  labels: false,
  firms: false,
  nasa: false,
};

export const DEFAULT_LIVE_STATE: LiveState = {
  selectedSlug: null,
  filter: { text: "", bucket: "all" },
  layers: DEFAULT_LAYER_VISIBILITY,
  nasaOpacity: DEFAULT_NASA_OPACITY,
};

function parseBucket(raw: string | null): FleetBucket {
  if (!raw) return "all";
  return VALID_BUCKETS.has(raw) ? (raw as FleetBucket) : "all";
}

function parseLayers(raw: string | null): LayerVisibility {
  if (raw == null) return { ...DEFAULT_LAYER_VISIBILITY };
  const visible = new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length > 0),
  );
  const out = { ...DEFAULT_LAYER_VISIBILITY };
  for (const key of ALL_LAYERS) {
    out[key] = visible.has(key);
  }
  return out;
}

function serializeLayers(layers: LayerVisibility): string | null {
  const visible = ALL_LAYERS.filter((k) => layers[k]);
  // If layers match the default, omit the param entirely so the URL stays clean.
  const allDefault = ALL_LAYERS.every(
    (k) => layers[k] === DEFAULT_LAYER_VISIBILITY[k],
  );
  if (allDefault) return null;
  return visible.join(",");
}

function parseNasaOpacity(raw: string | null): number {
  if (raw == null) return DEFAULT_NASA_OPACITY;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_NASA_OPACITY;
  return Math.max(0, Math.min(1, n));
}

export function readLiveState(searchParams: URLSearchParams): LiveState {
  const slug = searchParams.get("v");
  const text = searchParams.get("q") ?? "";
  const bucket = parseBucket(searchParams.get("bucket"));
  const layers = parseLayers(searchParams.get("layers"));
  const nasaOpacity = parseNasaOpacity(searchParams.get("nasaO"));
  return {
    selectedSlug: slug && slug.trim().length > 0 ? slug : null,
    filter: { text, bucket },
    layers,
    nasaOpacity,
  };
}

export function writeLiveState(state: LiveState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.selectedSlug) params.set("v", state.selectedSlug);
  if (state.filter.text.trim().length > 0) params.set("q", state.filter.text);
  if (state.filter.bucket !== "all") params.set("bucket", state.filter.bucket);
  const layersStr = serializeLayers(state.layers);
  if (layersStr != null) params.set("layers", layersStr);
  // Persist NASA opacity only when off-default + the layer is on.
  if (
    state.layers.nasa &&
    Math.abs(state.nasaOpacity - DEFAULT_NASA_OPACITY) > 0.005
  ) {
    params.set("nasaO", state.nasaOpacity.toFixed(2));
  }
  return params;
}

export function liveStateToUrl(
  pathname: string,
  state: LiveState,
): string {
  const params = writeLiveState(state);
  const qs = params.toString();
  return qs.length > 0 ? `${pathname}?${qs}` : pathname;
}
