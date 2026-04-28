"use client";

import * as React from "react";
import type { VesselHistory } from "@/lib/trail-types";
import { RANGE_TO_DAYS, type TimelineRange } from "@/lib/timeline-state";

type CacheEntry = {
  ts: number;
  history: VesselHistory;
};

// Per-tab in-memory cache so range toggles don't re-hit /api on the way
// back. Keyed by `${slug}|${days}`. 60-second TTL matches the server's
// Cache-Control on the same endpoint.
const CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60_000;

function cacheKey(slug: string, days: number): string {
  return `${slug}|${days}`;
}

export function useVesselHistory(
  apiBase: string,
  slug: string,
  range: TimelineRange,
): {
  history: VesselHistory | null;
  loading: boolean;
  error: Error | null;
} {
  const days = RANGE_TO_DAYS[range];
  const [history, setHistory] = React.useState<VesselHistory | null>(() => {
    const hit = CACHE.get(cacheKey(slug, days));
    return hit && Date.now() - hit.ts < CACHE_TTL_MS ? hit.history : null;
  });
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<Error | null>(null);

  React.useEffect(() => {
    if (!apiBase || !slug) return;
    const key = cacheKey(slug, days);
    const cached = CACHE.get(key);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      setHistory(cached.history);
      return;
    }

    const ac = new AbortController();
    setLoading(true);
    setError(null);

    const url = `${apiBase.replace(/\/+$/, "")}/api/vessels/${encodeURIComponent(slug)}/positions?days=${days}`;
    fetch(url, { signal: ac.signal, headers: { accept: "application/json" } })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as VesselHistory;
      })
      .then((data) => {
        CACHE.set(key, { ts: Date.now(), history: data });
        setHistory(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setError(err instanceof Error ? err : new Error(String(err)));
        setLoading(false);
      });

    return () => ac.abort();
  }, [apiBase, slug, days]);

  return { history, loading, error };
}

/**
 * Returns a copy of `history` truncated to positions <= currentIso and
 * events <= currentIso. Used by VesselHistoryMap to drive the trail
 * progressively as the scrubber moves.
 */
export function filterHistoryUpTo(
  history: VesselHistory | null,
  currentIso: string,
): VesselHistory | null {
  if (!history) return null;
  const cur = currentIso;
  return {
    ...history,
    positions: history.positions.filter((p) => p.ts <= cur),
    events: history.events.filter((e) => e.ts <= cur),
  };
}
