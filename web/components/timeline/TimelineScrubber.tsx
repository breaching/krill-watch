"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  RANGE_TO_DAYS,
  SPEEDS,
  rangeBoundaries,
  ratioToTimestamp,
  shiftMinutes,
  timestampToRatio,
  type TimelineRange,
  type TimelineSpeed,
} from "@/lib/timeline-state";
import type { TrailEvent } from "@/lib/trail-types";
import type { SeverityKey } from "@/lib/tokens";
import { useTimelinePlayback } from "@/hooks/useTimelinePlayback";
import { TimelineRangeSelector } from "./TimelineRangeSelector";
import { TimelineMarker } from "./TimelineMarker";

type Locale = "fr" | "en";

type Props = {
  range: TimelineRange;
  onRangeChange: (r: TimelineRange) => void;
  current: string;
  onCurrentChange: (ts: string) => void;
  events: TrailEvent[];
  isPlaying: boolean;
  onPlayPause: () => void;
  speedMultiplier: TimelineSpeed;
  onSpeedChange: (s: TimelineSpeed) => void;
  locale: Locale;
  className?: string;
  // Mobile-friendly compact mode (range becomes a <select>, speed hidden).
  compact?: boolean;
};

const STRINGS: Record<
  Locale,
  {
    rangeLabels: Record<TimelineRange, string>;
    play: string;
    pause: string;
    speed: string;
    now: string;
    sliderAria: string;
  }
> = {
  fr: {
    rangeLabels: { "24h": "24 h", "7d": "7 j", "30d": "30 j", "90d": "90 j" },
    play: "Lire",
    pause: "Pause",
    speed: "Vitesse",
    now: "maintenant",
    sliderAria: "Curseur temporel",
  },
  en: {
    rangeLabels: { "24h": "24 h", "7d": "7 d", "30d": "30 d", "90d": "90 d" },
    play: "Play",
    pause: "Pause",
    speed: "Speed",
    now: "now",
    sliderAria: "Time scrubber",
  },
};

function formatHuman(ts: string, locale: Locale): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TimelineScrubber({
  range,
  onRangeChange,
  current,
  onCurrentChange,
  events,
  isPlaying,
  onPlayPause,
  speedMultiplier,
  onSpeedChange,
  locale,
  className,
  compact = false,
}: Props) {
  const t = STRINGS[locale];
  // `now` stays null until after hydration so SSR and first client render
  // produce identical DOM. Initialising with `new Date()` here would diverge
  // by ~150 ms between server and client and trip a React hydration mismatch
  // on aria-valuemin/max/now and the cursor's left/width style.
  const [now, setNow] = React.useState<Date | null>(null);

  React.useEffect(() => {
    setNow(new Date());
    // Refresh `now` once a minute so the right edge of the timeline keeps
    // moving while the page is open.
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const { from, to } = React.useMemo(
    () => (now ? rangeBoundaries(range, now) : { from: "", to: "" }),
    [range, now],
  );
  const ratio = now ? timestampToRatio(current, from, to) : 0;

  const trackRef = React.useRef<HTMLDivElement | null>(null);

  useTimelinePlayback({
    isPlaying,
    current,
    range,
    speedMultiplier,
    onTick: onCurrentChange,
  });

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track) return;
    track.setPointerCapture(e.pointerId);
    handlePointer(e.clientX);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.buttons & 1) !== 1) return;
    handlePointer(e.clientX);
  };

  const handlePointer = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return;
    const r = track.getBoundingClientRect();
    if (r.width <= 0) return;
    const x = Math.max(0, Math.min(r.width, clientX - r.left));
    const ts = ratioToTimestamp(x / r.width, from, to);
    onCurrentChange(ts);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      onPlayPause();
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      onCurrentChange(from);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      onCurrentChange(to);
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const delta = e.key === "ArrowLeft" ? -1 : 1;
      const minutes = e.shiftKey ? 10 : 1;
      onCurrentChange(shiftMinutes(current, delta * minutes, range, now ?? new Date()));
    }
  };

  const eventMarkers = React.useMemo(() => {
    if (!now) return [];
    return events
      .map((ev, idx) => {
        const r = timestampToRatio(ev.ts, from, to);
        if (r < 0 || r > 1) return null;
        const sevKey = (ev.severity as SeverityKey | undefined) ?? null;
        return (
          <TimelineMarker
            key={`${ev.ts}-${idx}`}
            position={r}
            type={ev.type}
            severity={sevKey}
            label={`${ev.type}${ev.zone ? ` · ${ev.zone}` : ""} · ${formatHuman(ev.ts, locale)}`}
            onClick={() => onCurrentChange(ev.ts)}
          />
        );
      })
      .filter(Boolean);
  }, [events, from, to, locale, onCurrentChange]);

  return (
    <div
      className={cn(
        "w-full bg-[color:var(--color-surface)] border border-[color:var(--color-border)] rounded-xl px-4 py-3 text-sm",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <TimelineRangeSelector
          value={range}
          onChange={onRangeChange}
          labels={t.rangeLabels}
          compact={compact}
          ariaLabel={t.sliderAria}
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPlayPause}
            aria-label={isPlaying ? t.pause : t.play}
            title={isPlaying ? t.pause : t.play}
            className={cn(
              "inline-flex items-center justify-center w-8 h-8 rounded-md border",
              "border-[color:var(--color-border)] hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--color-bg)]",
            )}
          >
            <span aria-hidden="true">{isPlaying ? "⏸" : "▶"}</span>
          </button>
          {!compact ? (
            <div role="group" aria-label={t.speed} className="flex gap-1">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={s === speedMultiplier}
                  onClick={() => onSpeedChange(s)}
                  className={cn(
                    "text-[0.7rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-sm border transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)]",
                    s === speedMultiplier
                      ? "border-[color:var(--color-accent)] text-[color:var(--color-accent)]"
                      : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]",
                  )}
                >
                  {s}×
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="relative pt-4">
        {eventMarkers}
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label={t.sliderAria}
          aria-valuemin={now ? Date.parse(from) : undefined}
          aria-valuemax={now ? Date.parse(to) : undefined}
          aria-valuenow={now ? Date.parse(current) : undefined}
          aria-valuetext={now ? formatHuman(current, locale) : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onKeyDown={onKeyDown}
          className={cn(
            "relative h-2 rounded-full cursor-pointer touch-none select-none",
            "bg-[color:var(--color-surface-2)]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--color-bg)]",
          )}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-[color:var(--color-accent)]/40"
            style={{ width: `${ratio * 100}%` }}
            aria-hidden="true"
          />
          <div
            className="absolute -top-1 -translate-x-1/2 w-4 h-4 rounded-full bg-[color:var(--color-accent)] shadow"
            style={{ left: `${ratio * 100}%` }}
            aria-hidden="true"
          />
        </div>

        <div className="mt-2 flex items-center justify-between text-[0.65rem] font-mono text-[color:var(--color-text-muted)] tabular-nums">
          <span>−{RANGE_TO_DAYS[range]}{locale === "fr" ? " j" : " d"}</span>
          <span className="text-[color:var(--color-text)]">
            {now ? formatHuman(current, locale) : " "}
          </span>
          <span>{t.now}</span>
        </div>
      </div>
    </div>
  );
}

export default TimelineScrubber;
