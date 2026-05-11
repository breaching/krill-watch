"use client";

import * as React from "react";
import type { Map as MaplibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { VesselTrail } from "@/components/map/VesselTrail";
import { localizeNavigationControl } from "@/components/map/style-toggle-control";
import { useVesselHistory } from "@/lib/use-vessel-history";
import type { Locale } from "@/lib/i18n";

const BASEMAP_DARK_URL =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

type Props = {
  vesselSlug: string;
  apiBase: string;
  position: { lat: number; lon: number } | null;
  detectedAt: string;
  severity: "CRITICAL" | "SUSPICIOUS" | "WATCH";
  locale: Locale;
};

const STRINGS = {
  fr: {
    incidentMarker: "Lieu de l'incident",
    loading: "Chargement de la trace…",
    error: "Carte indisponible - service OSINT injoignable.",
  },
  en: {
    incidentMarker: "Incident location",
    loading: "Loading trail…",
    error: "Map unavailable - OSINT service unreachable.",
  },
} as const;

const SEVERITY_COLOR: Record<Props["severity"], string> = {
  CRITICAL: "#ff3b3b",
  SUSPICIOUS: "#ffb05a",
  WATCH: "#5ec8ff",
};

// 7-day window centred on the incident - maps cleanly to the 7d tile in
// useVesselHistory. We then filter positions client-side to the [-3.5d,
// +3.5d] band around `detectedAt` so the trail tells the story of the
// incident itself rather than seven days of arbitrary travel.
const HISTORY_WINDOW_HOURS = 7 * 24;

export function IncidentMap({
  vesselSlug,
  apiBase,
  position,
  detectedAt,
  severity,
  locale,
}: Props) {
  const t = STRINGS[locale];
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [map, setMap] = React.useState<MaplibreMap | null>(null);
  const detectedTs = React.useMemo(() => Date.parse(detectedAt), [detectedAt]);

  const { history, loading, error } = useVesselHistory(apiBase, vesselSlug, "7d");

  const focusHistory = React.useMemo(() => {
    if (!history || Number.isNaN(detectedTs)) return history;
    const halfWindowMs = (HISTORY_WINDOW_HOURS / 2) * 3600 * 1000;
    const lo = detectedTs - halfWindowMs;
    const hi = detectedTs + halfWindowMs;
    return {
      ...history,
      positions: history.positions.filter((p) => {
        const t = Date.parse(p.ts);
        return t >= lo && t <= hi;
      }),
    };
  }, [history, detectedTs]);

  // Init map once. Centred on incident if we have a position, otherwise
  // a reasonable default (Antarctic Peninsula area).
  React.useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;
    let m: MaplibreMap | null = null;
    const center: [number, number] = position
      ? [position.lon, position.lat]
      : [-50, -60];

    void import("maplibre-gl").then(({ Map: MapGL, NavigationControl, ScaleControl, Marker }) => {
      if (cancelled || !containerRef.current) return;
      m = new MapGL({
        container: containerRef.current,
        style: BASEMAP_DARK_URL,
        center,
        zoom: position ? 5 : 3,
        attributionControl: { compact: true },
      });
      m.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
      localizeNavigationControl(m.getContainer(), locale);
      m.addControl(new ScaleControl({ unit: "nautical" }), "bottom-left");

      m.on("load", () => {
        if (cancelled || !m) return;

        if (position) {
          // Marker = a glowing dot in the severity colour. Implemented as a
          // div element rather than a Symbol layer so we can drive the
          // pulse animation purely with CSS keyframes (defined in
          // globals.css) and skip a Mapbox sprite.
          const el = document.createElement("div");
          el.className = "incident-marker";
          el.style.setProperty("--incident-color", SEVERITY_COLOR[severity]);
          el.setAttribute("aria-label", t.incidentMarker);
          new Marker({ element: el }).setLngLat(center).addTo(m);
        }

        setMap(m);
      });
    });

    return () => {
      cancelled = true;
      if (m) m.remove();
    };
  }, [position, severity, t.incidentMarker]);

  return (
    <div className="relative w-full h-[480px] rounded-2xl overflow-hidden border border-[color:var(--color-border)]">
      <div ref={containerRef} className="absolute inset-0" />
      <VesselTrail map={map} history={focusHistory ?? null} />
      {loading && (
        <div className="absolute top-3 left-3 px-3 py-1.5 text-xs font-mono rounded-full bg-[color:var(--color-surface)]/90 backdrop-blur border border-[color:var(--color-border)]">
          {t.loading}
        </div>
      )}
      {error && !loading && (
        <div className="absolute top-3 left-3 px-3 py-1.5 text-xs font-mono rounded-full bg-[color:var(--color-surface)]/90 backdrop-blur border border-[color:var(--color-danger)] text-[color:var(--color-danger)]">
          {t.error}
        </div>
      )}
    </div>
  );
}

export default IncidentMap;
