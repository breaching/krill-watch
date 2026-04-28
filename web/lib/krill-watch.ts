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

export function watchUrl(): string {
  return baseUrl() ?? "https://github.com/dubusalexispro/krill-watch";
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
