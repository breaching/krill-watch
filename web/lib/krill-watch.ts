// Live integration with the companion OSINT API exposed by the Python
// dashboard at the repo root. Reads `NEXT_PUBLIC_KRILL_WATCH_API` (server side,
// since we render server-side) — falls back to `null` if unset or unreachable,
// and the UI falls back to static seed data. Cached for 5 minutes.

export type KrillWatchStats = {
  fleet_size: number;
  tracked: number;
  by_severity: Record<string, number>;
  in_mpa: number;
  in_penguin_buffer: number;
  in_ccamlr_subarea: number;
  ownership_pending: number;
  last_position_seen_at: string | null;
  gfw_snapshot_at: string | null;
  generated_at: string;
};

export type Position = {
  ts: string | null;
  lat: number;
  lon: number;
  sog_knots: number | null;
  cog_deg: number | null;
};

export type VesselEvent = {
  ts: string | null;
  event_type: string;
  zone_id: string | null;
  zone_name: string | null;
  severity: string | null;
  lat: number | null;
  lon: number | null;
  payload?: Record<string, unknown> | null;
};

export type VesselTimeline = {
  slug: string;
  vessel_name: string;
  mmsi: string | null;
  imo: string | null;
  flag: string | null;
  since: string;
  until: string;
  positions: Position[];
  events: VesselEvent[];
  decimated: boolean;
  raw_count: number;
  generated_at: string;
};

export type Severity = "CRITICAL" | "SUSPICIOUS" | "WATCH" | "NORMAL" | "UNKNOWN" | "CPWF";

export type FleetVesselSummary = {
  slug: string;
  name: string;
  imo: string | null;
  mmsi: string | null;
  flag: string;
  operator: string;
  registered_owner: string | null;
  ownership_pending: boolean;
  vessel_type: string | null;
  friendly: boolean;
  severity: Severity;
  current_zones: string[];
  last_position: { lat: number; lon: number; ts: string | null } | null;
  last_seen: string | null;
  updated_at: string | null;
};

export type FleetSummary = {
  generated_at: string | null;
  count: number;
  vessels: FleetVesselSummary[];
};

const REVALIDATE_SECONDS = 300; // 5 min — keep load on the OSINT box low.
const REVALIDATE_TIMELINE_SECONDS = 60; // shorter — vessel UI is investigator-grade and benefits from fresher data.

function baseUrl(): string | null {
  const raw =
    process.env.KRILL_WATCH_API ?? process.env.NEXT_PUBLIC_KRILL_WATCH_API ?? "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed || null;
}

export async function fetchLiveStats(): Promise<KrillWatchStats | null> {
  const base = baseUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/stats`, {
      next: { revalidate: REVALIDATE_SECONDS, tags: ["krill-watch-stats"] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as KrillWatchStats;
    if (typeof json.fleet_size !== "number") return null;
    return json;
  } catch {
    return null;
  }
}

export function watchUrl(): string {
  return baseUrl() ?? "https://github.com/dubusalexispro/krill-watch";
}

export async function fetchVesselTimeline(
  slug: string,
  sinceISO: string,
  untilISO: string,
): Promise<VesselTimeline | null> {
  const base = baseUrl();
  if (!base) return null;
  const url =
    `${base}/api/vessels/${encodeURIComponent(slug)}/timeline` +
    `?since=${encodeURIComponent(sinceISO)}&until=${encodeURIComponent(untilISO)}`;
  try {
    const res = await fetch(url, {
      next: { revalidate: REVALIDATE_TIMELINE_SECONDS, tags: [`krill-watch-timeline-${slug}`] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as VesselTimeline;
    if (typeof json.slug !== "string") return null;
    return json;
  } catch {
    return null;
  }
}

export async function fetchFleetSummary(): Promise<FleetSummary | null> {
  const base = baseUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/vessels`, {
      next: { revalidate: 60, tags: ["krill-watch-fleet"] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as FleetSummary;
    if (!Array.isArray(json.vessels)) return null;
    return json;
  } catch {
    return null;
  }
}

export type WindowKey = "24h" | "7d" | "30d" | "90d";

export const WINDOW_HOURS: Record<WindowKey, number> = {
  "24h": 24,
  "7d": 24 * 7,
  "30d": 24 * 30,
  "90d": 24 * 90,
};

export function isWindowKey(value: string | undefined | null): value is WindowKey {
  return value === "24h" || value === "7d" || value === "30d" || value === "90d";
}

export function windowToRange(key: WindowKey, now: Date = new Date()): { since: string; until: string } {
  const sinceMs = now.getTime() - WINDOW_HOURS[key] * 3600 * 1000;
  return {
    since: new Date(sinceMs).toISOString(),
    until: now.toISOString(),
  };
}
