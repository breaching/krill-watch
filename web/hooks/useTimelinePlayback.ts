"use client";

import * as React from "react";
import {
  RANGE_TO_DAYS,
  type TimelineRange,
  type TimelineSpeed,
} from "@/lib/timeline-state";

type Options = {
  isPlaying: boolean;
  current: string;
  range: TimelineRange;
  speedMultiplier: TimelineSpeed;
  onTick: (newCurrent: string) => void;
  onComplete?: () => void;
  // Tick interval in ms — exposed for tests; defaults to 200ms which keeps
  // the cursor smooth on a 30-day timeline at 1× without burning the CPU.
  tickMs?: number;
};

// Drives a setInterval that advances `current` while `isPlaying` is true.
// The actual elapsed time on each tick is multiplied by `speedMultiplier`
// so 100× lets a user fast-forward 30 days in ~5 minutes of wall-clock.
// Stops automatically (and emits onComplete) when current passes "now".
export function useTimelinePlayback({
  isPlaying,
  current,
  range,
  speedMultiplier,
  onTick,
  onComplete,
  tickMs = 200,
}: Options): void {
  const onTickRef = React.useRef(onTick);
  const onCompleteRef = React.useRef(onComplete);
  React.useEffect(() => {
    onTickRef.current = onTick;
  }, [onTick]);
  React.useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  React.useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = tickMs;
    const id = window.setInterval(() => {
      const t = Date.parse(current);
      if (!Number.isFinite(t)) return;
      const advanceMs = intervalMs * speedMultiplier;
      const next = new Date(t + advanceMs);
      const now = Date.now();
      if (next.getTime() >= now) {
        onTickRef.current(new Date(now).toISOString());
        onCompleteRef.current?.();
        return;
      }
      onTickRef.current(next.toISOString());
    }, intervalMs);
    return () => window.clearInterval(id);
    // We intentionally exclude `current` from deps — the interval reads it
    // through closure on each tick. Including it would reset the interval
    // on every tick and break playback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, speedMultiplier, range, tickMs, current]);

  // RANGE_TO_DAYS imported only to keep the API symmetric with tests that
  // may want the boundary; not used in the closure body itself.
  void RANGE_TO_DAYS;
}
