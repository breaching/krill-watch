"use client";

import { useEffect, useRef, useCallback } from "react";
import type { Map, Popup, IControl } from "maplibre-gl";

export type FleetPosition = {
  mmsi: string;
  lat: number | null;
  lon: number | null;
  ts: string | null;
  name?: string;
  slug?: string;
  flag?: string;
  friendly?: boolean;
};

export type AmbientPosition = {
  mmsi: string;
  lat: number | null;
  lon: number | null;
  ts: string | null;
};

type Props = {
  fleet: FleetPosition[];
  ambient: AmbientPosition[];
  showAmbient: boolean;
  apiBase: string;
  locale?: "fr" | "en";
};

function formatTs(ts: string | null): string {
  if (!ts) return "unknown";
  try {
    return new Date(ts).toLocaleString("en-GB", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
      hour12: false,
    }) + " UTC";
  } catch {
    return ts;
  }
}

const STYLE_KEY = "krillMapStyle";
type StyleMode = "map" | "satellite";

function getInitialStyle(): StyleMode {
  if (typeof window === "undefined") return "map";
  const saved = window.localStorage.getItem(STYLE_KEY);
  return saved === "satellite" ? "satellite" : "map";
}

function makeStyleToggleControl(
  initial: StyleMode,
  onToggle: (next: StyleMode) => void,
  locale: "fr" | "en",
): IControl {
  let current: StyleMode = initial;
  let container: HTMLDivElement | null = null;
  let button: HTMLButtonElement | null = null;

  const labels = locale === "fr"
    ? { map: "Vue carte", satellite: "Vue satellite" }
    : { map: "Map view", satellite: "Satellite view" };

  const render = () => {
    if (!button) return;
    const next: StyleMode = current === "map" ? "satellite" : "map";
    button.textContent = next === "satellite" ? "🛰" : "🗺";
    button.title = labels[next];
    button.setAttribute("aria-label", labels[next]);
    button.setAttribute("aria-pressed", current === "satellite" ? "true" : "false");
  };

  return {
    onAdd() {
      container = document.createElement("div");
      container.className = "maplibregl-ctrl maplibregl-ctrl-group";

      button = document.createElement("button");
      button.type = "button";
      button.style.fontSize = "18px";
      button.style.lineHeight = "1";
      button.addEventListener("click", () => {
        current = current === "map" ? "satellite" : "map";
        try { window.localStorage.setItem(STYLE_KEY, current); } catch {}
        onToggle(current);
        render();
      });
      container.appendChild(button);

      render();
      return container;
    },
    onRemove() {
      if (container?.parentNode) container.parentNode.removeChild(container);
      container = null;
      button = null;
    },
  };
}

function applyStyle(map: Map, mode: StyleMode) {
  const osmVisible = mode === "map" ? "visible" : "none";
  const satVisible = mode === "satellite" ? "visible" : "none";
  if (map.getLayer("osm-background")) {
    map.setLayoutProperty("osm-background", "visibility", osmVisible);
  }
  if (map.getLayer("satellite-background")) {
    map.setLayoutProperty("satellite-background", "visibility", satVisible);
  }
}

export function FleetMap({ fleet, ambient, showAmbient, locale = "en" }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const popupRef = useRef<Popup | null>(null);

  const fleetGeoJson = {
    type: "FeatureCollection" as const,
    features: fleet
      .filter((p) => p.lat != null && p.lon != null)
      .map((p) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [p.lon!, p.lat!] },
        properties: {
          mmsi: p.mmsi,
          name: p.name ?? p.mmsi,
          slug: p.slug ?? "",
          ts: p.ts ?? "",
          friendly: p.friendly ? "1" : "0",
        },
      })),
  };

  const ambientGeoJson = {
    type: "FeatureCollection" as const,
    features: ambient
      .filter((p) => p.lat != null && p.lon != null)
      .map((p) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [p.lon!, p.lat!] },
        properties: { mmsi: p.mmsi, ts: p.ts ?? "" },
      })),
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const src = map.getSource("fleet-positions") as { setData?: (d: unknown) => void } | undefined;
    if (src?.setData) src.setData(fleetGeoJson);
  }, [fleet]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const src = map.getSource("ambient-positions") as { setData?: (d: unknown) => void } | undefined;
    if (src?.setData) src.setData(ambientGeoJson);
    const layer = map.getLayer("ambient-dots");
    if (layer) map.setLayoutProperty("ambient-dots", "visibility", showAmbient ? "visible" : "none");
  }, [ambient, showAmbient]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAmbientClick = useCallback((e: { features?: Array<{properties: Record<string, unknown>}> | null; lngLat: {lng: number; lat: number} }) => {
    const map = mapRef.current;
    if (!map || !e.features?.length) return;
    const props = e.features[0].properties;
    const mmsi = String(props.mmsi ?? "");
    const ts = String(props.ts ?? "");
    const content = `
      <div style="font-family:monospace;font-size:12px;line-height:1.6;color:#e7ecf3">
        <strong>MMSI: ${mmsi}</strong><br/>
        Last seen: ${formatTs(ts)}<br/>
        <a href="https://www.marinetraffic.com/en/ais/details/ships/mmsi:${mmsi}"
           target="_blank" rel="noreferrer"
           style="color:#5ec8ff">Open in MarineTraffic ↗</a>
      </div>
    `;
    if (popupRef.current) popupRef.current.remove();
    import("maplibre-gl").then(({ Popup }) => {
      popupRef.current = new Popup({ closeButton: true, maxWidth: "260px" })
        .setLngLat([e.lngLat.lng, e.lngLat.lat])
        .setHTML(content)
        .addTo(map);
    });
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let map: Map;
    const initialStyle = getInitialStyle();

    import("maplibre-gl").then(({ Map: MapGL, NavigationControl }) => {
      map = new MapGL({
        container: containerRef.current!,
        style: {
          version: 8,
          sources: {
            "osm-tiles": {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              attribution: "© OpenStreetMap contributors",
            },
            "satellite-tiles": {
              type: "raster",
              tiles: [
                "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
              ],
              tileSize: 256,
              attribution: "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
            },
          },
          layers: [
            {
              id: "osm-background",
              type: "raster",
              source: "osm-tiles",
              layout: { visibility: initialStyle === "map" ? "visible" : "none" },
            },
            {
              id: "satellite-background",
              type: "raster",
              source: "satellite-tiles",
              layout: { visibility: initialStyle === "satellite" ? "visible" : "none" },
            },
          ],
        },
        center: [-45, -60],
        zoom: 3,
      });
      mapRef.current = map;

      map.addControl(new NavigationControl(), "top-right");
      map.addControl(
        makeStyleToggleControl(initialStyle, (next) => applyStyle(map, next), locale),
        "top-right",
      );

      map.on("load", () => {
        map.addSource("fleet-positions", { type: "geojson", data: fleetGeoJson });
        map.addLayer({
          id: "fleet-dots",
          type: "circle",
          source: "fleet-positions",
          paint: {
            "circle-radius": 7,
            "circle-color": ["case",
              ["==", ["get", "friendly"], "1"], "#ffe357",
              "#ff3b6b"
            ],
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#06080d",
          },
        });

        map.addSource("ambient-positions", { type: "geojson", data: ambientGeoJson });
        map.addLayer({
          id: "ambient-dots",
          type: "circle",
          source: "ambient-positions",
          layout: { visibility: showAmbient ? "visible" : "none" },
          paint: {
            "circle-radius": 4,
            "circle-color": "#97a2b6",
            "circle-opacity": 0.6,
          },
        });

        map.on("click", "fleet-dots", (e) => {
          if (!e.features?.length) return;
          const slug = e.features[0].properties.slug;
          if (slug) window.location.href = `/${locale}/vessels/${slug}`;
        });

        map.on("click", "ambient-dots", handleAmbientClick);

        for (const layer of ["fleet-dots", "ambient-dots"]) {
          map.on("mouseenter", layer, () => { map.getCanvas().style.cursor = "pointer"; });
          map.on("mouseleave", layer, () => { map.getCanvas().style.cursor = ""; });
        }
      });
    });

    return () => {
      if (popupRef.current) popupRef.current.remove();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={containerRef}
      className="w-full rounded-xl overflow-hidden border border-[color:var(--color-border)]"
      style={{ height: "480px" }}
      aria-label="Fleet map"
    />
  );
}
