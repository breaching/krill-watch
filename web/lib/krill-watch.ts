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

const REVALIDATE_SECONDS = 300; // 5 min — keep load on the OSINT box low.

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

export function apiBaseUrl(): string | null {
  return baseUrl();
}

export type LivePosition = {
  mmsi: string;
  ts: string | null;
  lat: number | null;
  lon: number | null;
  sog_knots: number | null;
  cog_deg: number | null;
  name?: string;
  slug?: string;
  flag?: string;
  friendly?: boolean;
};

export async function fetchLivePositions(): Promise<LivePosition[]> {
  const base = baseUrl();
  if (!base) return [];
  try {
    const res = await fetch(`${base}/api/positions/live?hours=24`, {
      next: { revalidate: 60, tags: ["krill-watch-positions"] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { positions: LivePosition[] };
    return data.positions ?? [];
  } catch {
    return [];
  }
}

export type VesselEvent = {
  id: number;
  vessel_slug: string;
  vessel_name: string | null;
  mmsi: string | null;
  ts: string;
  event_type: string;
  zone_id: string | null;
  zone_name: string | null;
  severity: string | null;
  lat: number | null;
  lon: number | null;
  payload: Record<string, unknown> | null;
};

export type Incident = {
  id: string;
  date: string;
  vessel_slug: string | null;
  incident_type: string;
  title: string;
  summary: string;
  /** Optional French translation. When present, /fr renders this instead of `title`. */
  title_fr?: string | null;
  /** Optional French translation. When present, /fr renders this instead of `summary`. */
  summary_fr?: string | null;
  source_urls: string[];
  confidence: "HIGH" | "MEDIUM" | "LOW" | string;
  tags: string[];
};

export type VesselDetail = {
  summary: {
    slug: string;
    name: string;
    imo: string | null;
    mmsi: string | null;
    flag: string | null;
    operator: string | null;
    severity: string;
    current_zones: string[];
    last_position: { lat: number; lon: number; ts: string } | null;
    last_seen: string | null;
    friendly: boolean;
  };
  events: VesselEvent[];
  incidents?: Incident[];
};

export type VesselSummary = {
  slug: string;
  name: string;
  mmsi: string | null;
  imo: string | null;
  flag: string | null;
  severity: string;
  current_zones: string[];
  last_position: {
    lat: number;
    lon: number;
    ts: string | null;
    port_name?: string | null;
    port_country?: string | null;
    port_note?: string | null;
  } | null;
  last_seen: string | null;
  friendly: boolean;
  // "ais" = real (or last) AIS ping; "home_port" = no AIS, fallback to
  // last known public-record port. ``null`` for vessels with neither.
  position_source?: "ais" | "home_port" | null;
};

// Best-effort wrapper around /api/vessels — the dashboard returns either
// a bare array or an envelope `{ vessels: [...] }` depending on backend
// version. We accept both, drop anything malformed.
export async function fetchVesselSummaries(): Promise<VesselSummary[]> {
  const base = baseUrl();
  if (!base) return [];
  try {
    const res = await fetch(`${base}/api/vessels`, {
      next: { revalidate: 60, tags: ["krill-watch-vessels"] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return [];
    const raw = (await res.json()) as unknown;
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray((raw as { vessels?: unknown }).vessels)
      ? ((raw as { vessels: unknown[] }).vessels)
      : [];
    return list.filter(
      (v): v is VesselSummary =>
        !!v && typeof v === "object" && typeof (v as VesselSummary).slug === "string",
    );
  } catch {
    return [];
  }
}

const SEVERITY_ORDER: Record<string, number> = {
  CRITICAL: 0,
  SUSPICIOUS: 1,
  WATCH: 2,
  NORMAL: 3,
};

// Excluded from "active alerts": NORMAL is fine, CPWF is the friendly campaign
// vessel (never an alert), UNKNOWN means severity hasn't been computed yet.
const NON_ALERT_SEVERITIES = new Set(["NORMAL", "CPWF", "UNKNOWN", ""]);

export async function fetchTopAlerts(n: number): Promise<VesselSummary[]> {
  const all = await fetchVesselSummaries();
  return all
    .filter((v) => v.severity && !NON_ALERT_SEVERITIES.has(v.severity) && !v.friendly)
    .sort((a, b) => {
      const ai = SEVERITY_ORDER[a.severity] ?? 99;
      const bi = SEVERITY_ORDER[b.severity] ?? 99;
      if (ai !== bi) return ai - bi;
      // Tie-break: most recent last_seen first
      const at = a.last_seen ? Date.parse(a.last_seen) : 0;
      const bt = b.last_seen ? Date.parse(b.last_seen) : 0;
      return bt - at;
    })
    .slice(0, n);
}

export type KrillWatchHealth = {
  status: string;
  ts: string;
  version: string;
  schema_version: number;
  ais_stream: { configured: boolean };
  gfw: {
    snapshot_at: string | null;
    next_refresh_at: string | null;
    cache: {
      has_api_key: boolean;
      cache_only_mode: boolean;
      entries: number;
      newest_age_seconds: number | null;
      stale_entries: number;
    };
  };
  workers_disabled: boolean;
};

// Health check is short-lived: 30s revalidate so the freshness pill in the
// footer reflects the current state of the OSINT box without polling.
export async function fetchHealth(): Promise<KrillWatchHealth | null> {
  const base = baseUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/health`, {
      next: { revalidate: 30, tags: ["krill-watch-health"] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as KrillWatchHealth;
    if (typeof json.status !== "string") return null;
    return json;
  } catch {
    return null;
  }
}

export async function fetchVesselDetail(slug: string): Promise<VesselDetail | null> {
  const base = baseUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/vessels/${slug}`, {
      next: { revalidate: 60, tags: [`vessel-${slug}`] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as VesselDetail;
  } catch {
    return null;
  }
}

// OpenSanctions matches for one vessel — backed by /api/vessels/{slug}/sanctions
// which itself caches the upstream call for 24 h. We re-validate every 6 h
// on the Next.js side so a freshly-cached upstream response surfaces within
// the same working day on the static-rendered vessel page.
export type SanctionsMatchPayload = {
  entity_id: string;
  caption: string;
  schema: string;
  score: number;
  topics: string[];
  datasets: string[];
  matched_field: string;
  matched_value: string;
  source_url: string;
};

export type VesselSanctionsResponse = {
  slug: string;
  queried_at: string;
  imo: string | null;
  name: string | null;
  flag: string | null;
  count: number;
  matches: SanctionsMatchPayload[];
  provider: string;
  provider_url: string;
  min_score: number;
};

export async function fetchVesselSanctions(
  slug: string,
): Promise<VesselSanctionsResponse | null> {
  const base = baseUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/vessels/${slug}/sanctions`, {
      next: { revalidate: 21600, tags: [`vessel-sanctions-${slug}`] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as VesselSanctionsResponse;
  } catch {
    return null;
  }
}

// Wikidata + Wikipedia operator background — backed by
// /api/vessels/{slug}/operator-background which itself caches the upstream
// for 7 days. Refresh the Next.js fetch cache once a day.
export type OperatorBackgroundPayload = {
  query: string;
  wikidata_id: string | null;
  wikidata_url: string | null;
  label: string | null;
  description: string | null;
  country: string | null;
  headquarters: string | null;
  founded: string | null;
  parent_organisation: string | null;
  industry: string | null;
  website: string | null;
  ticker: string | null;
  opencorporates_id: string | null;
  wikipedia_title: string | null;
  wikipedia_url: string | null;
  wikipedia_extract: string | null;
  wikipedia_thumbnail: string | null;
};

export type VesselOperatorBackgroundResponse = {
  slug: string;
  operator: string | null;
  background: OperatorBackgroundPayload | null;
  provider: string;
  provider_url?: string;
  queried_at: string;
};

// NASA FIRMS thermal hot-spot detections in the krill operating area.
// Surfaces fishing-vessel candidates that are *not* visible in AIS — the
// satellite picks up the work-deck lights at night. Returns an empty array
// (and configured=false) when the upstream key is missing so the map layer
// can render a clean empty state instead of throwing.
export type FirmsDetection = {
  lat: number;
  lon: number;
  ts: string; // ISO 8601 UTC; FIRMS rounds to the satellite pass minute
  confidence: string;
  bright_ti4: number | null;
  frp: number | null;
  daynight: string;
  type: number;
  satellite: string;
  instrument: string;
};

export type FirmsResponse = {
  configured: boolean;
  generated_at: string;
  source: string;
  day_range: number;
  offshore_only: boolean;
  count: number;
  detections: FirmsDetection[];
};

export async function fetchFirmsRecent(
  apiBase: string | null,
  days = 5,
): Promise<FirmsResponse | null> {
  if (!apiBase) return null;
  try {
    const res = await fetch(
      `${apiBase.replace(/\/+$/, "")}/api/firms/recent?days=${days}`,
      { cache: "no-store", headers: { accept: "application/json" } },
    );
    if (!res.ok) return null;
    return (await res.json()) as FirmsResponse;
  } catch {
    return null;
  }
}

export async function fetchVesselOperatorBackground(
  slug: string,
): Promise<VesselOperatorBackgroundResponse | null> {
  const base = baseUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/vessels/${slug}/operator-background`, {
      next: { revalidate: 86400, tags: [`vessel-operator-${slug}`] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as VesselOperatorBackgroundResponse;
  } catch {
    return null;
  }
}
