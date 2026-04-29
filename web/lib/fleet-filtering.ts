// Pure helpers for the fleet sidebar (search + bucket filter + severity sort).
// Mirrors the legacy frontend/app.js behaviour with one tightening: "live"
// requires a last_seen timestamp within 24h (the legacy code only checked for
// the presence of last_position.lat, which never expires).

import type { VesselSummary } from "@/lib/krill-watch";

export type FleetBucket = "all" | "at-risk" | "live" | "in-mpa";

export type FleetFilter = {
  text: string;
  bucket: FleetBucket;
};

export const AT_RISK_SEVERITIES: ReadonlySet<string> = new Set([
  "CRITICAL",
  "SUSPICIOUS",
  "WATCH",
]);

const LIVE_WINDOW_MS = 24 * 60 * 60 * 1000;

const SEVERITY_RANK: Record<string, number> = {
  CRITICAL: 0,
  SUSPICIOUS: 1,
  WATCH: 2,
  CPWF: 3,
  NORMAL: 4,
  UNKNOWN: 5,
};

function severityRank(s: string | null | undefined): number {
  if (!s) return SEVERITY_RANK.UNKNOWN;
  return SEVERITY_RANK[s] ?? SEVERITY_RANK.UNKNOWN;
}

function isLive(vessel: VesselSummary, now: number): boolean {
  if (!vessel.last_seen) return false;
  const t = Date.parse(vessel.last_seen);
  if (!Number.isFinite(t)) return false;
  return now - t <= LIVE_WINDOW_MS;
}

function isInMpa(vessel: VesselSummary): boolean {
  return vessel.current_zones.some((z) => z.startsWith("MPA-"));
}

function matchesText(vessel: VesselSummary, term: string): boolean {
  if (!term) return true;
  const hay = `${vessel.name} ${vessel.imo ?? ""} ${vessel.mmsi ?? ""} ${vessel.flag ?? ""} ${vessel.slug}`.toLowerCase();
  return hay.includes(term);
}

export function applyFilter(
  vessels: VesselSummary[],
  filter: FleetFilter,
  now: number = Date.now(),
): VesselSummary[] {
  const term = filter.text.trim().toLowerCase();
  return vessels.filter((v) => {
    if (!matchesText(v, term)) return false;
    switch (filter.bucket) {
      case "at-risk":
        return AT_RISK_SEVERITIES.has(v.severity);
      case "live":
        return isLive(v, now);
      case "in-mpa":
        return isInMpa(v);
      case "all":
      default:
        return true;
    }
  });
}

export function sortBySeverity(vessels: VesselSummary[]): VesselSummary[] {
  return [...vessels].sort((a, b) => {
    const ra = severityRank(a.severity);
    const rb = severityRank(b.severity);
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name);
  });
}

export function countBySeverity(
  vessels: VesselSummary[],
): Record<string, number> {
  const counts: Record<string, number> = {
    CRITICAL: 0,
    SUSPICIOUS: 0,
    WATCH: 0,
    CPWF: 0,
    NORMAL: 0,
    UNKNOWN: 0,
  };
  for (const v of vessels) {
    const key = v.severity || "UNKNOWN";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}
