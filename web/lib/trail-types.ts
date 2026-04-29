// Mirrors the JSON contract published by GET /api/vessels/{slug}/positions
// (P2-T01). Lives next to fleet-filtering / live-url-state so the rest of
// the map stack can import a single source of truth for the historical
// shape without reaching into a generated client.

export type TrailSeverity =
  | "CRITICAL"
  | "SUSPICIOUS"
  | "WATCH"
  | "NORMAL"
  | "CPWF"
  | "UNKNOWN";

export type TrailEventType =
  | "ZONE_ENTERED"
  | "ZONE_LEFT"
  | "AIS_GAP_OPENED"
  | "AIS_GAP_CLOSED"
  | "SEVERITY_CHANGED";

export type TrailPosition = {
  ts: string;
  lat: number;
  lon: number;
  sog: number | null;
  cog: number | null;
  severity: TrailSeverity;
  in_zones: string[];
  ais_gap_open: boolean;
};

export type TrailEvent = {
  ts: string;
  type: TrailEventType;
  zone?: string | null;
  severity?: TrailSeverity | null;
};

export type VesselHistory = {
  vessel: { slug: string; name: string | null };
  range: { from: string; to: string; days: number };
  downsample: string | null;
  positions: TrailPosition[];
  events: TrailEvent[];
};
