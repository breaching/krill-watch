"use client";

import { useEffect, useRef, useCallback } from "react";
import type { Map, Popup } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { connectStream, type StreamEvent } from "@/lib/sse-client";
import {
  addZoneSource,
  addZoneLayers,
  setZonesData,
  setZonesVisibility,
} from "@/components/map/layers/zonesLayers";
import {
  addPenguinLayers,
  setPenguinVisibility,
} from "@/components/map/layers/penguinLayers";
import {
  addGraticuleLayer,
  setGraticuleVisibility,
} from "@/components/map/layers/graticule";
import {
  makeStyleToggleControl,
  getInitialStyle,
  pickControlPosition,
  type StyleMode,
} from "@/components/map/style-toggle-control";

export type LiveFleetVessel = {
  mmsi: string;
  slug: string;
  name: string;
  flag?: string | null;
  severity?: string | null;
  friendly?: boolean;
  current_zones?: string[];
  last_position: {
    lat: number;
    lon: number;
    ts?: string | null;
    sog?: number | null;
    cog?: number | null;
  } | null;
  last_seen?: string | null;
};

export type AmbientPosition = {
  mmsi: string;
  lat: number;
  lon: number;
  ts?: string | null;
};

type Props = {
  mode: "live" | "static";
  apiBase: string;
  initialFleet?: LiveFleetVessel[];
  initialAmbient?: AmbientPosition[];
  zones?: unknown;
  selectedSlug?: string | null;
  onSelectVessel?: (slug: string | null) => void;
  showAmbient: boolean;
  showZones: boolean;
  showD1MPA: boolean;
  showGraticule: boolean;
  showLabels: boolean;
  show24hTracks: boolean;
  locale: "fr" | "en";
};

const SEVERITY_COLOR: Record<string, string> = {
  CRITICAL: "#ff3860",
  SUSPICIOUS: "#ffb020",
  WATCH: "#c084fc",
  NORMAL: "#2ecc71",
  CPWF: "#00d1ff",
  UNKNOWN: "#6b7a8c",
};

const ALPHA3_TO_ALPHA2: Record<string, string> = {
  NOR: "NO", CHN: "CN", HKG: "HK", KOR: "KR", CHL: "CL", KNA: "KN", NAM: "NA",
  RUS: "RU", UKR: "UA", GBR: "GB", USA: "US", JPN: "JP", PAN: "PA", LBR: "LR",
  MLT: "MT", BHS: "BS", VCT: "VC", VUT: "VU", BLZ: "BZ", COM: "KM",
  POL: "PL", ESP: "ES", PRT: "PT", FRA: "FR", DEU: "DE",
};

function flagAlpha2(code?: string | null): string {
  if (!code) return "XX";
  const c = code.toUpperCase();
  if (c.length === 3) return ALPHA3_TO_ALPHA2[c] || "XX";
  return c.length === 2 ? c : "XX";
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c] ?? c
  ));
}

const BASEMAP_DARK_URL = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

const BASEMAP_SATELLITE = {
  version: 8,
  sources: {
    "esri-imagery": {
      type: "raster",
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "Imagery: Esri, Maxar, Earthstar Geographics, GIS User Community",
    },
    "carto-labels": {
      type: "raster",
      tiles: ["https://basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap, © CARTO",
    },
  },
  layers: [
    { id: "imagery", type: "raster", source: "esri-imagery" },
    { id: "labels", type: "raster", source: "carto-labels", paint: { "raster-opacity": 0.85 } },
  ],
} as const;

export function LiveTrackerMap(props: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const fleetRef = useRef<LiveFleetVessel[]>(props.initialFleet ?? []);
  const ambientRef = useRef<AmbientPosition[]>(props.initialAmbient ?? []);
  const flagsRequestedRef = useRef<Set<string>>(new Set());
  const styleModeRef = useRef<StyleMode>(typeof window !== "undefined" ? getInitialStyle() : "map");

  // Refs for handlers/props that the long-lived map listeners need to read
  // without going stale. The mount effect captures these refs once; the
  // callbacks dereference at fire time so the user always gets the latest.
  const onSelectVesselRef = useRef(props.onSelectVessel);
  useEffect(() => { onSelectVesselRef.current = props.onSelectVessel; }, [props.onSelectVessel]);

  // -------- GeoJSON builders --------

  const buildVesselsGeoJson = useCallback(() => {
    const features = fleetRef.current
      .filter((v) => v.last_position && v.last_position.lat != null && v.last_position.lon != null)
      .map((v) => {
        const pos = v.last_position!;
        const a2 = flagAlpha2(v.flag);
        const sev = v.severity || "UNKNOWN";
        const properties: Record<string, unknown> = {
          slug: v.slug,
          name: v.name,
          flag: v.flag ?? "",
          flag_a2: a2,
          severity: sev,
          color: SEVERITY_COLOR[sev] || SEVERITY_COLOR.UNKNOWN,
          friendly: v.friendly ? 1 : 0,
        };
        if (pos.cog != null) properties.cog = pos.cog;
        return {
          type: "Feature" as const,
          geometry: { type: "Point" as const, coordinates: [pos.lon, pos.lat] },
          properties,
        };
      });
    return { type: "FeatureCollection" as const, features };
  }, []);

  const buildAmbientGeoJson = useCallback(() => ({
    type: "FeatureCollection" as const,
    features: ambientRef.current
      .filter((p) => p.lat != null && p.lon != null)
      .map((p) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [p.lon, p.lat] },
        properties: { mmsi: p.mmsi, ts: p.ts ?? "" },
      })),
  }), []);

  const buildSelectedHaloGeoJson = useCallback((slug: string | null | undefined) => {
    if (!slug) return { type: "FeatureCollection" as const, features: [] };
    const v = fleetRef.current.find((x) => x.slug === slug);
    if (!v?.last_position) return { type: "FeatureCollection" as const, features: [] };
    return {
      type: "FeatureCollection" as const,
      features: [{
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [v.last_position.lon, v.last_position.lat] },
        properties: { slug },
      }],
    };
  }, []);

  // -------- Source updates --------

  const refreshVesselsSource = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const src = map.getSource("vessels") as { setData?: (d: unknown) => void } | undefined;
    src?.setData?.(buildVesselsGeoJson());
  }, [buildVesselsGeoJson]);

  const refreshAmbientSource = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const src = map.getSource("ambient") as { setData?: (d: unknown) => void } | undefined;
    src?.setData?.(buildAmbientGeoJson());
  }, [buildAmbientGeoJson]);

  const refreshSelectedHalo = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const src = map.getSource("selected-halo") as { setData?: (d: unknown) => void } | undefined;
    src?.setData?.(buildSelectedHaloGeoJson(props.selectedSlug));
  }, [buildSelectedHaloGeoJson, props.selectedSlug]);

  // -------- Flag icons (fetched lazily per fleet) --------

  const ensureFlagImage = useCallback((a2: string) => {
    const map = mapRef.current;
    if (!map) return;
    if (!a2 || a2.length !== 2 || a2 === "XX") return;
    const key = `flag-${a2}`;
    if (flagsRequestedRef.current.has(key)) return;
    flagsRequestedRef.current.add(key);
    if (map.hasImage(key)) return;

    const img = new Image(40, 27);
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const m = mapRef.current;
      if (!m || m.hasImage(key)) return;
      try { m.addImage(key, img); } catch { /* race; harmless */ }
      // Force a redraw so the new icon picks up
      const src = m.getSource("vessels") as { setData?: (d: unknown) => void } | undefined;
      src?.setData?.(buildVesselsGeoJson());
    };
    img.onerror = () => { /* fallback to flag-XX */ };
    img.src = `https://flagcdn.com/w40/${a2.toLowerCase()}.png`;
  }, [buildVesselsGeoJson]);

  const preloadFleetFlags = useCallback(() => {
    const codes = new Set<string>();
    for (const v of fleetRef.current) {
      const a2 = flagAlpha2(v.flag);
      if (a2 && a2 !== "XX") codes.add(a2);
    }
    for (const a2 of codes) ensureFlagImage(a2);
  }, [ensureFlagImage]);

  // -------- Layer install (every source + layer for the live tracker) --------

  const installAllLayers = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    addZoneSource(map);
    addZoneLayers(map);
    addPenguinLayers(map);
    addGraticuleLayer(map, props.showGraticule);

    if (!map.getSource("tracks")) {
      map.addSource("tracks", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    }
    if (!map.getLayer("track-line")) {
      map.addLayer({
        id: "track-line",
        type: "line",
        source: "tracks",
        layout: {
          visibility: props.show24hTracks ? "visible" : "none",
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": ["match", ["get", "severity"],
            "CRITICAL", "#ff3860",
            "SUSPICIOUS", "#ffb020",
            "WATCH", "#c084fc",
            "CPWF", "#00d1ff",
            "#2ecc71",
          ],
          "line-width": 2,
          "line-opacity": 0.85,
        },
      });
    }

    // COG arrow (registered before vessels-arrow uses it)
    if (!map.hasImage("cog-arrow")) {
      const size = 14;
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.moveTo(size / 2, 1);
        ctx.lineTo(size - 1, size - 2);
        ctx.lineTo(1, size - 2);
        ctx.closePath();
        ctx.fill();
        const data = ctx.getImageData(0, 0, size, size).data;
        map.addImage("cog-arrow", { width: size, height: size, data });
      }
    }

    // Fallback flag icon for unknown alpha-2 codes
    if (!map.hasImage("flag-XX")) {
      const w = 24, h = 16;
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#3a4254";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#6b7a8c";
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
        ctx.fillStyle = "#cfd6e0";
        ctx.font = "700 11px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", w / 2, h / 2 + 1);
        const data = ctx.getImageData(0, 0, w, h).data;
        map.addImage("flag-XX", { width: w, height: h, data });
      }
    }

    // Selected-halo (added before vessels source so the halo renders under
    // the dot — MapLibre draws layers in declaration order).
    if (!map.getSource("selected-halo")) {
      map.addSource("selected-halo", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "selected-halo",
        type: "circle",
        source: "selected-halo",
        paint: {
          "circle-radius": 28,
          "circle-color": "#ffffff",
          "circle-opacity": 0,
          "circle-stroke-color": "#5ec8ff",
          "circle-stroke-width": 2,
          "circle-stroke-opacity": 0.85,
        },
      });
    }

    // Vessels source + 5 layers (halo / arrow / dot / flag / label)
    if (!map.getSource("vessels")) {
      map.addSource("vessels", { type: "geojson", data: { type: "FeatureCollection", features: [] } });

      map.addLayer({
        id: "vessels-halo",
        type: "circle",
        source: "vessels",
        paint: {
          "circle-radius": ["case", ["==", ["get", "severity"], "CRITICAL"], 22, 14],
          "circle-color": ["get", "color"],
          "circle-opacity": ["case", ["==", ["get", "severity"], "CRITICAL"], 0.30, 0.15],
          "circle-stroke-width": 0,
        },
      });

      map.addLayer({
        id: "vessels-arrow",
        type: "symbol",
        source: "vessels",
        filter: ["has", "cog"],
        layout: {
          "icon-image": "cog-arrow",
          "icon-size": 0.7,
          "icon-rotate": ["get", "cog"],
          "icon-rotation-alignment": "map",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "icon-offset": [0, -14],
        },
      });

      map.addLayer({
        id: "vessels-dot",
        type: "circle",
        source: "vessels",
        paint: {
          "circle-radius": ["case", ["==", ["get", "severity"], "CRITICAL"], 8, 6.5],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#fff",
          "circle-stroke-width": 1.5,
          "circle-opacity": 0.95,
        },
      });

      map.addLayer({
        id: "vessels-flag",
        type: "symbol",
        source: "vessels",
        layout: {
          "icon-image": ["coalesce",
            ["image", ["concat", "flag-", ["get", "flag_a2"]]],
            ["image", "flag-XX"],
          ],
          "icon-size": 0.85,
          "icon-offset": [0, -22],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });

      map.addLayer({
        id: "vessels-label",
        type: "symbol",
        source: "vessels",
        layout: {
          "text-field": ["get", "name"],
          "text-size": 11,
          "text-offset": [0, 1.3],
          "text-anchor": "top",
          "text-allow-overlap": false,
          "visibility": props.showLabels ? "visible" : "none",
        },
        paint: {
          "text-color": "#e3ecf6",
          "text-halo-color": "#0b0e13",
          "text-halo-width": 1.6,
        },
      });

      map.on("click", "vessels-dot", (e) => {
        if (!e.features?.length) return;
        const slug = String(e.features[0].properties?.slug || "");
        onSelectVesselRef.current?.(slug || null);
      });

      map.on("mouseenter", "vessels-dot", (e) => {
        map.getCanvas().style.cursor = "pointer";
        if (!e.features?.length) return;
        const f = e.features[0];
        const name = escapeHtml(String(f.properties?.name || "Vessel"));
        const sev = String(f.properties?.severity || "UNKNOWN");
        if (popupRef.current) popupRef.current.remove();
        void import("maplibre-gl").then(({ Popup }) => {
          const m = mapRef.current;
          if (!m) return;
          popupRef.current = new Popup({ closeButton: false, closeOnClick: false, maxWidth: "200px" })
            .setLngLat(e.lngLat)
            .setHTML(
              `<div style="font-family:sans-serif;font-size:12px;color:#e3ecf6">` +
              `<strong>${name}</strong><br/>` +
              `<span style="opacity:0.8">${sev}</span>` +
              `</div>`,
            )
            .addTo(m);
        });
      });

      map.on("mouseleave", "vessels-dot", () => {
        map.getCanvas().style.cursor = "";
        if (popupRef.current) {
          popupRef.current.remove();
          popupRef.current = null;
        }
      });
    }

    // Ambient (non-fleet) traffic dots
    if (!map.getSource("ambient")) {
      map.addSource("ambient", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "ambient-dots",
        type: "circle",
        source: "ambient",
        layout: { visibility: props.showAmbient ? "visible" : "none" },
        paint: {
          "circle-radius": 4,
          "circle-color": "#97a2b6",
          "circle-opacity": 0.6,
        },
      });
    }

    // Re-apply visibility (style swap re-creates layers but loses their state)
    setZonesVisibility(map, props.showZones);
    setPenguinVisibility(map, props.showD1MPA);
    setGraticuleVisibility(map, props.showGraticule);
  }, [
    props.showAmbient,
    props.showZones,
    props.showD1MPA,
    props.showGraticule,
    props.showLabels,
    props.show24hTracks,
  ]);

  // -------- Zones data fetch --------

  const loadZones = useCallback(async () => {
    const map = mapRef.current;
    if (!map) return;
    if (props.zones) {
      setZonesData(map, props.zones);
      return;
    }
    try {
      const res = await fetch(`${props.apiBase}/api/zones`, { cache: "force-cache" });
      if (!res.ok) return;
      const fc = await res.json();
      const m = mapRef.current;
      if (m) setZonesData(m, fc);
    } catch { /* silent — zones are non-critical for boot */ }
  }, [props.apiBase, props.zones]);

  // -------- Initial fleet/ambient fetch (live mode only, falls back to /api/vessels) --------

  const fetchInitialFleet = useCallback(async () => {
    if (props.initialFleet) {
      fleetRef.current = props.initialFleet;
      preloadFleetFlags();
      refreshVesselsSource();
      refreshSelectedHalo();
      return;
    }
    if (props.mode !== "live") return;
    try {
      const res = await fetch(`${props.apiBase}/api/vessels`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { vessels: LiveFleetVessel[] };
      fleetRef.current = data.vessels || [];
      preloadFleetFlags();
      refreshVesselsSource();
      refreshSelectedHalo();
    } catch { /* silent */ }
  }, [props.apiBase, props.mode, props.initialFleet, preloadFleetFlags, refreshVesselsSource, refreshSelectedHalo]);

  const fetchAmbient = useCallback(async () => {
    if (!props.showAmbient) return;
    if (props.initialAmbient) {
      ambientRef.current = props.initialAmbient;
      refreshAmbientSource();
      return;
    }
    try {
      const res = await fetch(
        `${props.apiBase}/api/positions/in-zone?zone=convention_area&hours=24&exclude_fleet=true`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const data = (await res.json()) as { positions: AmbientPosition[] };
      ambientRef.current = data.positions || [];
      refreshAmbientSource();
    } catch { /* silent */ }
  }, [props.apiBase, props.showAmbient, props.initialAmbient, refreshAmbientSource]);

  // -------- SSE event handler --------

  const handleStreamEvent = useCallback((ev: StreamEvent) => {
    if (ev.type !== "fleet_update") return;
    let touched = false;
    const fleet = fleetRef.current;
    for (const update of ev.positions) {
      const idx = fleet.findIndex((v) => v.mmsi === update.mmsi);
      if (idx < 0) continue;
      const cur = fleet[idx];
      fleet[idx] = {
        ...cur,
        severity: update.severity || cur.severity,
        current_zones: update.zones || cur.current_zones,
        last_position: {
          lat: update.lat,
          lon: update.lon,
          ts: update.ts ?? null,
          sog: update.sog_knots ?? null,
          cog: update.cog_deg ?? null,
        },
        last_seen: update.ts ?? cur.last_seen,
      };
      touched = true;
    }
    if (touched) {
      refreshVesselsSource();
      refreshSelectedHalo();
    }
  }, [refreshVesselsSource, refreshSelectedHalo]);

  // -------- Style toggle handler (full setStyle reload) --------

  const handleStyleToggle = useCallback((next: StyleMode) => {
    const map = mapRef.current;
    if (!map) return;
    styleModeRef.current = next;
    map.setStyle(next === "satellite" ? (BASEMAP_SATELLITE as never) : BASEMAP_DARK_URL);
    map.once("style.load", () => {
      installAllLayers();
      void loadZones();
      refreshVesselsSource();
      refreshAmbientSource();
      refreshSelectedHalo();
    });
  }, [installAllLayers, loadZones, refreshVesselsSource, refreshAmbientSource, refreshSelectedHalo]);

  // -------- Mount: create the map (once) --------

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;
    let cleanupSse: (() => void) | null = null;

    void import("maplibre-gl").then(({ Map: MapGL, NavigationControl, ScaleControl }) => {
      if (cancelled || !containerRef.current) return;

      const map = new MapGL({
        container: containerRef.current,
        style: styleModeRef.current === "satellite" ? (BASEMAP_SATELLITE as never) : BASEMAP_DARK_URL,
        center: [-50, -60],
        zoom: 3,
        attributionControl: { compact: true },
      });
      mapRef.current = map;

      map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
      map.addControl(new ScaleControl({ unit: "nautical" }), "bottom-left");
      map.addControl(
        makeStyleToggleControl({
          initialMode: styleModeRef.current,
          onToggle: handleStyleToggle,
          locale: props.locale,
        }),
        pickControlPosition(),
      );

      map.on("load", () => {
        installAllLayers();
        void loadZones();
        void fetchInitialFleet();
        void fetchAmbient();

        if (props.mode === "live") {
          cleanupSse = connectStream({
            apiBase: props.apiBase,
            onEvent: handleStreamEvent,
          });
        }
      });
    });

    return () => {
      cancelled = true;
      if (cleanupSse) cleanupSse();
      if (popupRef.current) {
        popupRef.current.remove();
        popupRef.current = null;
      }
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -------- React to prop changes --------

  useEffect(() => {
    const map = mapRef.current;
    if (map) setZonesVisibility(map, props.showZones);
  }, [props.showZones]);

  useEffect(() => {
    const map = mapRef.current;
    if (map) setPenguinVisibility(map, props.showD1MPA);
  }, [props.showD1MPA]);

  useEffect(() => {
    const map = mapRef.current;
    if (map) setGraticuleVisibility(map, props.showGraticule);
  }, [props.showGraticule]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer("vessels-label")) {
      map.setLayoutProperty("vessels-label", "visibility", props.showLabels ? "visible" : "none");
    }
  }, [props.showLabels]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer("track-line")) {
      map.setLayoutProperty("track-line", "visibility", props.show24hTracks ? "visible" : "none");
    }
  }, [props.show24hTracks]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer("ambient-dots")) {
      map.setLayoutProperty("ambient-dots", "visibility", props.showAmbient ? "visible" : "none");
    }
    if (props.showAmbient) void fetchAmbient();
  }, [props.showAmbient, fetchAmbient]);

  useEffect(() => {
    refreshSelectedHalo();
  }, [props.selectedSlug, refreshSelectedHalo]);

  useEffect(() => {
    if (props.initialFleet) {
      fleetRef.current = props.initialFleet;
      preloadFleetFlags();
      refreshVesselsSource();
      refreshSelectedHalo();
    }
  }, [props.initialFleet, preloadFleetFlags, refreshVesselsSource, refreshSelectedHalo]);

  useEffect(() => {
    if (props.initialAmbient) {
      ambientRef.current = props.initialAmbient;
      refreshAmbientSource();
    }
  }, [props.initialAmbient, refreshAmbientSource]);

  useEffect(() => {
    const map = mapRef.current;
    if (map && props.zones) setZonesData(map, props.zones);
  }, [props.zones]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full rounded-xl overflow-hidden border border-[color:var(--color-border)]"
      role="region"
      aria-label={props.locale === "fr" ? "Carte du tracker en direct" : "Live tracker map"}
    />
  );
}
