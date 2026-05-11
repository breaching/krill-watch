// Pure helpers - turn a VesselHistory into the GeoJSON sources consumed by
// the trail layers (P2-T02). No React, no MapLibre dependency, no I/O.
//
// Strategy: instead of relying on `line-gradient` (which works only on
// FlatGL on web and forces a single LineString feature), we segment the
// trail into one LineString feature per stable-severity run. This stays
// compatible with raster basemaps + the satellite mode toggle from T02
// (P1-T02), and lets each segment carry its own data-driven `line-color`
// expression. The same approach handles AIS-gap segments cleanly: a gap
// breaks the polyline so we don't draw straight lines across a 6 h
// silence.

import type {
  TrailEvent,
  TrailPosition,
  TrailSeverity,
} from "@/lib/trail-types";

type LineFeature = {
  type: "Feature";
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
  properties: {
    severity: TrailSeverity;
    startTs: string;
    endTs: string;
    pointCount: number;
  };
};

type CurrentPointFeature = {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: {
    isCurrent: true;
    severity: TrailSeverity;
    ts: string;
  };
};

type EventMarkerFeature = {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: {
    type: TrailEvent["type"];
    severity: TrailSeverity | null;
    zone: string | null;
    ts: string;
  };
};

export type TrailFeatureCollection = {
  type: "FeatureCollection";
  features: (LineFeature | CurrentPointFeature)[];
};

export type EventMarkerCollection = {
  type: "FeatureCollection";
  features: EventMarkerFeature[];
};

export const EMPTY_FC: TrailFeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

export const EMPTY_EVENTS_FC: EventMarkerCollection = {
  type: "FeatureCollection",
  features: [],
};

function severityKey(s: TrailSeverity | null | undefined): TrailSeverity {
  if (!s) return "UNKNOWN";
  if (
    s === "CRITICAL" ||
    s === "SUSPICIOUS" ||
    s === "WATCH" ||
    s === "NORMAL" ||
    s === "CPWF" ||
    s === "UNKNOWN"
  ) {
    return s;
  }
  return "UNKNOWN";
}

/**
 * Walks the position list left-to-right and emits one LineString feature
 * per maximal run of consecutive points sharing the same severity. Each
 * run also stops on `ais_gap_open` so we never draw a straight line across
 * a >= 6 h AIS silence. The last point of run N is duplicated as the first
 * point of run N+1 so segments visually meet at the colour transition.
 */
export function positionsToTrailGeoJSON(
  positions: TrailPosition[],
): TrailFeatureCollection {
  const features: (LineFeature | CurrentPointFeature)[] = [];
  if (positions.length === 0) return { type: "FeatureCollection", features };

  let bufferCoords: [number, number][] = [];
  let bufferSeverity: TrailSeverity = severityKey(positions[0].severity);
  let bufferStartTs = positions[0].ts;
  let bufferLastTs = positions[0].ts;

  const flush = () => {
    if (bufferCoords.length >= 2) {
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: bufferCoords },
        properties: {
          severity: bufferSeverity,
          startTs: bufferStartTs,
          endTs: bufferLastTs,
          pointCount: bufferCoords.length,
        },
      });
    }
    bufferCoords = [];
  };

  for (let i = 0; i < positions.length; i++) {
    const p = positions[i];
    const sev = severityKey(p.severity);
    const coord: [number, number] = [p.lon, p.lat];

    // Break point: AIS gap opened on this point - flush previous run, then
    // start a new run with this point as the seed (no duplicate-of-last).
    if (p.ais_gap_open && bufferCoords.length > 0) {
      flush();
      bufferSeverity = sev;
      bufferStartTs = p.ts;
      bufferCoords = [coord];
      bufferLastTs = p.ts;
      continue;
    }

    if (bufferCoords.length === 0) {
      bufferCoords.push(coord);
      bufferSeverity = sev;
      bufferStartTs = p.ts;
      bufferLastTs = p.ts;
      continue;
    }

    if (sev !== bufferSeverity) {
      // Color change: close current run on the previous point, start a new
      // one that visually shares the transition vertex with the previous
      // segment (so there's no gap in the rendering).
      bufferCoords.push(coord);
      flush();
      bufferSeverity = sev;
      bufferStartTs = p.ts;
      bufferCoords = [coord];
      bufferLastTs = p.ts;
      continue;
    }

    bufferCoords.push(coord);
    bufferLastTs = p.ts;
  }
  flush();

  // The last position is the "current" - overlay a Point feature so the
  // trail layer can render a slightly bigger dot at the head.
  const last = positions[positions.length - 1];
  features.push({
    type: "Feature",
    geometry: { type: "Point", coordinates: [last.lon, last.lat] },
    properties: {
      isCurrent: true,
      severity: severityKey(last.severity),
      ts: last.ts,
    },
  });

  return { type: "FeatureCollection", features };
}

/**
 * Looks up each event's lat/lon by joining against the position with the
 * matching timestamp (or the closest preceding one when no exact match
 * exists, since downsampling can shift event timestamps off the bucket
 * grid). Events without a resolved coordinate are dropped silently.
 */
export function positionsToEventMarkers(
  events: TrailEvent[],
  positions: TrailPosition[],
): EventMarkerCollection {
  if (events.length === 0 || positions.length === 0) {
    return { type: "FeatureCollection", features: [] };
  }
  // Build a sorted-by-ts index for binary search; positions arrive sorted
  // ASC from the API so we trust that order.
  const tsList = positions.map((p) => p.ts);
  const features: EventMarkerFeature[] = [];

  for (const ev of events) {
    const pos = findClosestPosition(positions, tsList, ev.ts);
    if (!pos) continue;
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [pos.lon, pos.lat] },
      properties: {
        type: ev.type,
        severity: ev.severity ?? null,
        zone: ev.zone ?? null,
        ts: ev.ts,
      },
    });
  }
  return { type: "FeatureCollection", features };
}

function findClosestPosition(
  positions: TrailPosition[],
  tsList: string[],
  targetTs: string,
): TrailPosition | null {
  // Binary search for the largest index where tsList[i] <= targetTs.
  let lo = 0;
  let hi = tsList.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (tsList[mid] <= targetTs) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (best === -1) return positions[0] ?? null;
  return positions[best] ?? null;
}
