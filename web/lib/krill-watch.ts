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

export type ScoredEncounter = {
  encounter_id: string;
  start_utc: string | null;
  end_utc: string | null;
  duration_h: number;
  lat: number | null;
  lon: number | null;
  subarea: string | null;
  vessel_a: { name: string | null; imo: string | null; mmsi: string | null; flag: string | null; role: string | null };
  vessel_b: { name: string | null; imo: string | null; mmsi: string | null; flag: string | null; role: string | null };
  is_krill_priority: boolean;
  krill_operator_ids: string[];
  signals: {
    id: string;
    label: string;
    weight: number;
    triggered: boolean;
    raw_value: unknown;
    source_ref: string;
    source_url: string;
  }[];
  score: number;
  tier: "NORMAL" | "FLAGGED" | "CRITICAL";
  notes: string[];
};

export type TranshipmentsEnvelope = {
  since: string;
  until: string;
  days: number;
  filters: { tier: string | null; subarea: string | null };
  summary: {
    counts: { scanned: number; flagged: number; critical: number; below_threshold: number };
    operators_touched: string[];
    iuu_appearances: string[];
    calibration_version: string;
  };
  encounters: ScoredEncounter[];
  thresholds: { flagged: number; critical: number };
  generated_at: string;
};

export async function fetchTranshipments(
  days: number = 7,
  options: { tier?: string; subarea?: string } = {},
): Promise<TranshipmentsEnvelope | null> {
  const base = baseUrl();
  if (!base) return null;
  const sp = new URLSearchParams({ days: String(days) });
  if (options.tier) sp.set("tier", options.tier);
  if (options.subarea) sp.set("subarea", options.subarea);
  try {
    const res = await fetch(`${base}/api/transhipments?${sp.toString()}`, {
      next: { revalidate: 300, tags: ["krill-watch-transhipments"] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as TranshipmentsEnvelope;
    if (!Array.isArray(json.encounters)) return null;
    return json;
  } catch {
    return null;
  }
}

export type RecentEventsEnvelope = {
  count: number;
  events: VesselEvent[];
};

export async function fetchRecentEvents(limit: number = 30): Promise<RecentEventsEnvelope | null> {
  const base = baseUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/events?limit=${limit}`, {
      next: { revalidate: 60, tags: ["krill-watch-events"] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as RecentEventsEnvelope;
    if (!Array.isArray(json.events)) return null;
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
