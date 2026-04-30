"use client";

import * as React from "react";
import type { VesselSummary } from "@/lib/krill-watch";
import type { Locale } from "@/lib/i18n";

type Props = {
  vessels: VesselSummary[];
  locale: Locale;
};

const STRINGS: Record<
  Locale,
  {
    live: string;
    quiet: string;
    quietBody: (ago: string) => string;
    tracked: string;
    critical: string;
    suspicious: string;
    inMpa: string;
    seen: string;
    seconds: (n: number) => string;
    minutes: (n: number) => string;
    hours: (n: number) => string;
    days: (n: number) => string;
  }
> = {
  fr: {
    live: "EN DIRECT",
    quiet: "FLUX AIS CALME",
    quietBody: (ago) =>
      `Aucun ping AIS depuis ${ago}. Les positions affichées proviennent du dernier feed connu.`,
    tracked: "navires",
    critical: "critique",
    suspicious: "suspect",
    inMpa: "en AMP",
    seen: "Vue",
    seconds: (n) => `il y a ${n}s`,
    minutes: (n) => `il y a ${n} min`,
    hours: (n) => `il y a ${n} h`,
    days: (n) => `il y a ${n} j`,
  },
  en: {
    live: "LIVE",
    quiet: "AIS FEED QUIET",
    quietBody: (ago) =>
      `No AIS pings for ${ago}. Positions shown reflect the last known feed.`,
    tracked: "vessels",
    critical: "critical",
    suspicious: "suspicious",
    inMpa: "in MPA",
    seen: "Last",
    seconds: (n) => `${n}s ago`,
    minutes: (n) => `${n}m ago`,
    hours: (n) => `${n}h ago`,
    days: (n) => `${n}d ago`,
  },
};

// Threshold for the "quiet" warning. Tuned so the LIVE bucket (24 h window)
// stays at 0 without misleading anyone — if the freshest position is older
// than this, the LIVE counter is genuinely cold and the user should know.
const QUIET_THRESHOLD_MS = 6 * 60 * 60 * 1000;

function formatAgo(iso: string | null, t: (typeof STRINGS)["en"]): string | null {
  if (!iso) return null;
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms) || ms < 0) return null;
  const s = Math.floor(ms / 1000);
  if (s < 60) return t.seconds(s);
  const m = Math.floor(s / 60);
  if (m < 60) return t.minutes(m);
  const h = Math.floor(m / 60);
  if (h < 48) return t.hours(h);
  return t.days(Math.floor(h / 24));
}

// Floating status pill rendered over the live map. Reuses the visual
// language of the home-page LiveStatusBanner so the tracker reads as part
// of krill-free, not a separate app.
export function LiveStatsOverlay({ vessels, locale }: Props) {
  const t = STRINGS[locale];

  const stats = React.useMemo(() => {
    let critical = 0;
    let suspicious = 0;
    let inMpa = 0;
    let lastSeen: number | null = null;
    for (const v of vessels) {
      if (v.severity === "CRITICAL") critical += 1;
      else if (v.severity === "SUSPICIOUS") suspicious += 1;
      if (v.current_zones.some((z) => z.startsWith("MPA-"))) inMpa += 1;
      if (v.last_seen) {
        const ts = Date.parse(v.last_seen);
        if (Number.isFinite(ts) && (lastSeen == null || ts > lastSeen)) {
          lastSeen = ts;
        }
      }
    }
    return {
      tracked: vessels.length,
      critical,
      suspicious,
      inMpa,
      lastSeenIso: lastSeen != null ? new Date(lastSeen).toISOString() : null,
    };
  }, [vessels]);

  // Re-render once a minute so the "ago" stays roughly correct.
  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const ago = formatAgo(stats.lastSeenIso, t);

  // Quiet feed: freshest position is older than threshold → swap the green
  // LIVE chip for a warning so a journalist doesn't read LIVE: 0 as a bug.
  const lastSeenMs = stats.lastSeenIso ? Date.parse(stats.lastSeenIso) : null;
  const quiet =
    lastSeenMs != null &&
    Number.isFinite(lastSeenMs) &&
    Date.now() - lastSeenMs > QUIET_THRESHOLD_MS;

  return (
    <div
      className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-[5] max-w-[calc(100%-1.5rem)] flex flex-col items-center gap-2"
      role="status"
      aria-live="polite"
    >
      <div
        className="pointer-events-auto inline-flex items-center gap-3 px-4 py-2 rounded-full backdrop-blur-md
                   bg-[color:var(--color-surface)]/80 border border-[color:var(--color-border)]
                   shadow-lg text-xs font-mono uppercase tracking-wider whitespace-nowrap overflow-x-auto"
      >
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={
              quiet
                ? "inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-warn)]"
                : "inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-good)] animate-pulse"
            }
          />
          <span
            className={
              quiet
                ? "text-[color:var(--color-warn)]"
                : "text-[color:var(--color-good)]"
            }
          >
            {quiet ? t.quiet : t.live}
          </span>
        </span>
        <span className="text-[color:var(--color-text-muted)]">·</span>
        <Cell
          value={stats.tracked}
          label={t.tracked}
          color="var(--color-info)"
        />
        {stats.critical > 0 && (
          <>
            <span className="text-[color:var(--color-text-muted)]">·</span>
            <Cell
              value={stats.critical}
              label={t.critical}
              color="var(--color-danger)"
            />
          </>
        )}
        {stats.suspicious > 0 && (
          <>
            <span className="text-[color:var(--color-text-muted)]">·</span>
            <Cell
              value={stats.suspicious}
              label={t.suspicious}
              color="var(--color-warn)"
            />
          </>
        )}
        {stats.inMpa > 0 && (
          <>
            <span className="text-[color:var(--color-text-muted)]">·</span>
            <Cell
              value={stats.inMpa}
              label={t.inMpa}
              color="var(--color-danger)"
            />
          </>
        )}
        {ago && (
          <>
            <span className="text-[color:var(--color-text-muted)]">·</span>
            <span className="text-[color:var(--color-text-muted)]">
              {t.seen} {ago}
            </span>
          </>
        )}
      </div>
      {quiet && ago && (
        <p
          className="pointer-events-auto px-3 py-1.5 rounded-md bg-[color:var(--color-surface)]/85 border border-[color:var(--color-warn)]/40 text-[0.7rem] text-[color:var(--color-text-muted)] max-w-md text-center backdrop-blur-md"
        >
          {t.quietBody(ago)}
        </p>
      )}
    </div>
  );
}

function Cell({
  value,
  label,
  color,
}: {
  value: number;
  label: string;
  color: string;
}) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-sm font-bold tabular-nums" style={{ color }}>
        {value}
      </span>
      <span className="text-[color:var(--color-text-muted)]">{label}</span>
    </span>
  );
}

export default LiveStatsOverlay;
