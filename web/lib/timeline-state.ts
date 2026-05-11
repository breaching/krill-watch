// Timeline state shared by <TimelineScrubber> and the hooks that drive it
// (P2-T03). Pure helpers, no React.

export type TimelineRange = "24h" | "7d" | "30d" | "90d";

export type TimelineSpeed = 1 | 10 | 100 | 1000;

export type TimelineState = {
  range: TimelineRange;
  current: string; // ISO timestamp of cursor
  isPlaying: boolean;
  speedMultiplier: TimelineSpeed;
};

export const RANGE_TO_DAYS: Record<TimelineRange, number> = {
  "24h": 1,
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

export const RANGE_ORDER: TimelineRange[] = ["24h", "7d", "30d", "90d"];

export const SPEEDS: TimelineSpeed[] = [1, 10, 100, 1000];

export function rangeBoundaries(
  range: TimelineRange,
  now: Date = new Date(),
): { from: string; to: string } {
  const ms = RANGE_TO_DAYS[range] * 24 * 3600 * 1000;
  const to = now.toISOString();
  const from = new Date(now.getTime() - ms).toISOString();
  return { from, to };
}

export function clampToRange(
  ts: string,
  range: TimelineRange,
  now: Date = new Date(),
): string {
  const { from, to } = rangeBoundaries(range, now);
  if (ts < from) return from;
  if (ts > to) return to;
  return ts;
}

// Convert a timestamp to a 0..1 ratio inside the range, for slider track
// positioning. Inverse of `ratioToTimestamp`.
export function timestampToRatio(
  ts: string,
  from: string,
  to: string,
): number {
  const t = Date.parse(ts);
  const a = Date.parse(from);
  const b = Date.parse(to);
  if (!Number.isFinite(t) || !Number.isFinite(a) || !Number.isFinite(b) || b <= a) {
    return 0;
  }
  return Math.max(0, Math.min(1, (t - a) / (b - a)));
}

export function ratioToTimestamp(ratio: number, from: string, to: string): string {
  const a = Date.parse(from);
  const b = Date.parse(to);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return from;
  const clamped = Math.max(0, Math.min(1, ratio));
  return new Date(a + clamped * (b - a)).toISOString();
}

// Move the cursor by N minutes - used by keyboard arrows.
export function shiftMinutes(
  ts: string,
  minutes: number,
  range: TimelineRange,
  now: Date = new Date(),
): string {
  const t = Date.parse(ts);
  if (!Number.isFinite(t)) return ts;
  const next = new Date(t + minutes * 60_000).toISOString();
  return clampToRange(next, range, now);
}
