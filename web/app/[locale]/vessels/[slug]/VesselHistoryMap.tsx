"use client";

import * as React from "react";
import type { Map as MaplibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { VesselTrail } from "@/components/map/VesselTrail";
import { localizeNavigationControl } from "@/components/map/style-toggle-control";
import { TimelineScrubber } from "@/components/timeline/TimelineScrubber";
import {
  type TimelineRange,
  type TimelineSpeed,
  rangeBoundaries,
} from "@/lib/timeline-state";
import {
  filterHistoryUpTo,
  useVesselHistory,
} from "@/lib/use-vessel-history";
import type { Locale } from "@/lib/i18n";

const BASEMAP_DARK_URL =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

type Props = {
  slug: string;
  apiBase: string;
  locale: Locale;
};

const STRINGS = {
  fr: {
    title: "Historique 30 jours",
    loading: "Chargement de l'historique…",
    empty: "Aucune position enregistrée pour ce navire sur la fenêtre demandée.",
    error: "Historique indisponible - service OSINT injoignable.",
  },
  en: {
    title: "30-day history",
    loading: "Loading history…",
    empty: "No recorded positions for this vessel in the selected window.",
    error: "History unavailable - OSINT service unreachable.",
  },
} as const;

// Pick a default playback speed proportional to the range so a user clicking
// ▶ on a 30-day window doesn't watch the cursor crawl. Tuned so the full
// range plays through in ~5-10 minutes of wall-clock at the default speed.
const DEFAULT_SPEED_BY_RANGE: Record<TimelineRange, TimelineSpeed> = {
  "24h": 100,
  "7d": 1000,
  "30d": 1000,
  "90d": 1000,
};

export function VesselHistoryMap({ slug, apiBase, locale }: Props) {
  const t = STRINGS[locale];
  const [range, setRange] = React.useState<TimelineRange>("30d");
  // Empty initial value keeps SSR and first client render in sync; an
  // anchor is set in the effect below once the component has mounted, and
  // subsequently overridden by the latest position when history lands.
  const [current, setCurrent] = React.useState<string>("");
  const [isPlaying, setPlaying] = React.useState(false);
  const [speed, setSpeed] = React.useState<TimelineSpeed>(
    DEFAULT_SPEED_BY_RANGE["30d"],
  );

  const { history, loading, error } = useVesselHistory(apiBase, slug, range);

  // Set an initial cursor on the client so the scrubber has a value before
  // the history payload arrives. Using `new Date()` here is safe because it
  // only runs after hydration.
  React.useEffect(() => {
    setCurrent((cur) => cur || new Date().toISOString());
  }, []);

  // Anchor `current` at the latest position when the data lands so the
  // user lands on "now" rather than start-of-range.
  React.useEffect(() => {
    if (!history || history.positions.length === 0) return;
    const last = history.positions[history.positions.length - 1].ts;
    setCurrent(last);
  }, [history]);

  // Reset cursor when the user changes range so we don't end up outside
  // the new boundaries.
  React.useEffect(() => {
    const { to } = rangeBoundaries(range);
    setCurrent((cur) => (cur && cur > to ? to : cur));
  }, [range]);

  const visibleHistory = React.useMemo(
    () => filterHistoryUpTo(history, current),
    [history, current],
  );

  // Drive the play / pause / rewind UX so the scrubber feels like a video
  // player. When restarting from the end, rewind to the FIRST position so
  // the trail draws progressively from the moment data starts - rewinding
  // to the start of the range buried the user in dead time when the data
  // only covers the last day or two of a 30-day window.
  const handlePlayPause = React.useCallback(() => {
    setPlaying((playing) => {
      if (playing) return false;
      if (history && history.positions.length > 0) {
        const firstTs = history.positions[0].ts;
        const lastTs = history.positions[history.positions.length - 1].ts;
        if (!current || current >= lastTs) {
          setCurrent(firstTs);
        }
      } else {
        const { from, to } = rangeBoundaries(range);
        if (!current || current >= to) {
          setCurrent(from);
        }
      }
      return true;
    });
  }, [history, range, current]);

  // Auto-pause when the cursor catches up with the freshest data point
  // (or the range end if there's no data) so the playback stops cleanly
  // instead of inching forward at 1× as it chases real time.
  React.useEffect(() => {
    if (!isPlaying || !current) return;
    const endTs =
      history && history.positions.length > 0
        ? history.positions[history.positions.length - 1].ts
        : rangeBoundaries(range).to;
    if (current >= endTs) setPlaying(false);
  }, [isPlaying, current, history, range]);

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [map, setMap] = React.useState<MaplibreMap | null>(null);

  React.useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;
    let m: MaplibreMap | null = null;

    void import("maplibre-gl").then(({ Map: MapGL, NavigationControl, ScaleControl }) => {
      if (cancelled || !containerRef.current) return;
      m = new MapGL({
        container: containerRef.current,
        style: BASEMAP_DARK_URL,
        center: [-50, -60],
        zoom: 3,
        attributionControl: { compact: true },
      });
      m.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
      localizeNavigationControl(m.getContainer(), locale);
      m.addControl(new ScaleControl({ unit: "nautical" }), "bottom-left");
      m.on("load", () => {
        if (!cancelled) setMap(m);
      });
    });

    return () => {
      cancelled = true;
      if (m) m.remove();
      setMap(null);
    };
  }, []);

  // Auto-fit the map to the trail bounding box when the data first arrives.
  // Subsequent re-fits only happen when the user changes range - moving the
  // scrubber should not yank the viewport.
  const lastFitRangeRef = React.useRef<TimelineRange | null>(null);
  React.useEffect(() => {
    if (!map || !history || history.positions.length === 0) return;
    if (lastFitRangeRef.current === range) return;
    lastFitRangeRef.current = range;
    const lons = history.positions.map((p) => p.lon);
    const lats = history.positions.map((p) => p.lat);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    if ([minLon, maxLon, minLat, maxLat].some((v) => !Number.isFinite(v))) return;
    map.fitBounds(
      [
        [minLon, minLat],
        [maxLon, maxLat],
      ],
      { padding: 60, maxZoom: 8, duration: 0 },
    );
  }, [map, history, range]);

  return (
    <section className="space-y-3">
      <h2 className="text-xs uppercase tracking-wider font-mono text-[color:var(--color-text-muted)]">
        {t.title}
      </h2>
      <div className="relative rounded-xl overflow-hidden border border-[color:var(--color-border)]" style={{ height: 480 }}>
        <div ref={containerRef} className="w-full h-full" />
        <VesselTrail map={map} history={visibleHistory} />
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[color:var(--color-text-muted)] bg-[color:var(--color-bg)]/40">
            {t.loading}
          </div>
        ) : null}
        {error ? (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-xs font-mono bg-[color:var(--color-danger)]/10 text-[color:var(--color-danger)] border border-[color:var(--color-danger)]/40">
            {t.error}
          </div>
        ) : null}
        {!loading && history && history.positions.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[color:var(--color-text-muted)]">
            {t.empty}
          </div>
        ) : null}
      </div>

      <TimelineScrubber
        range={range}
        onRangeChange={setRange}
        current={current}
        onCurrentChange={setCurrent}
        events={history?.events ?? []}
        isPlaying={isPlaying}
        onPlayPause={handlePlayPause}
        speedMultiplier={speed}
        onSpeedChange={setSpeed}
        locale={locale}
      />
    </section>
  );
}

export default VesselHistoryMap;
