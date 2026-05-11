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
  localizeNavigationControl,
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
    port_name?: string | null;
    port_country?: string | null;
    port_note?: string | null;
  } | null;
  last_seen?: string | null;
  // "ais" = live (or last) AIS ping; "home_port" = no AIS, falling back to
  // the publicly-known last port. Frontend draws home-port markers as a
  // subdued grey diamond so the journalist never confuses them with a ping.
  // Typed as ``string`` (not a narrow union) so the schema-derived
  // ``VesselSummaryModel.position_source`` (``string | null``) flows through
  // without a per-callsite narrow; the only consumers compare against
  // ``"home_port"`` literally.
  position_source?: string | null;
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
  // NASA FIRMS thermal hot-spots - pulsing red markers for VIIRS detections
  // over open water in CCAMLR-48. Useful when AIS is quiet and the satellite
  // catches a vessel running its work-deck lights at night.
  showFirms?: boolean;
  // NASA GIBS true-color imagery overlay (VIIRS NOAA-20). Daily mosaic, ~3 h
  // latency from the satellite pass. Lets the user see clouds and the sea-ice
  // edge - meaningful context for krill fleet activity since trawlers track
  // the ice front. Date defaults to yesterday (UTC) since today's tile is
  // often not yet available.
  showNasa?: boolean;
  // 0..1 - applied to the raster layer's circle-opacity (default 0.6).
  // Slider in the parent UI lets the journalist dial it up/down to keep the
  // dot/zone overlays readable.
  nasaOpacity?: number;
  locale: "fr" | "en";
  // When "popup", clicks on a vessel show an inline popup with name, severity,
  // last position and a link to the dossier - used on /vessels where there's
  // no side drawer. Default "select" preserves the /live behaviour.
  clickAction?: "select" | "popup";
  // Fires whenever the ambient layer is fetched. Lets parents show the count
  // (and "(0)") next to the toggle so users know the fetch happened even when
  // the AIS feed is quiet.
  onAmbientCount?: (count: number) => void;
  // Fires whenever the FIRMS layer is fetched. ``configured: false`` means
  // the FIRMS_MAP_KEY env is unset - the layer will always be empty and the
  // toggle should reflect that.
  onFirmsCount?: (count: number, configured: boolean) => void;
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
  ISL: "IS", FRO: "FO", IRL: "IE", SWE: "SE", FIN: "FI", DNK: "DK",
  CAN: "CA", MEX: "MX", BRA: "BR", ARG: "AR", PER: "PE", URY: "UY",
  ZAF: "ZA", AUS: "AU", NZL: "NZ", IDN: "ID", THA: "TH", VNM: "VN",
  PHL: "PH", MYS: "MY", SGP: "SG", IND: "IN", TWN: "TW",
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

// NASA GIBS WMTS tile template for daily VIIRS NOAA-20 true-colour imagery.
// EPSG:3857 (web mercator), max zoom 9, JPEG tiles. The product reaches the
// CDN ~3 h after the satellite pass - today's tile is usually missing for
// the first 6 h UTC, so we default to "yesterday" (UTC) which is always
// available. The journalist can override with a specific date via the prop.
const NASA_GIBS_LAYER = "VIIRS_NOAA20_CorrectedReflectance_TrueColor";
const NASA_GIBS_TILE_TEMPLATE = (date: string) =>
  `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${NASA_GIBS_LAYER}/default/${date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;

function nasaDefaultDate(): string {
  // UTC-yesterday in YYYY-MM-DD. Crossing UTC midnight is fine - GIBS
  // serves the previous day's mosaic well into the next day.
  const d = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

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
  // True when popupRef holds a sticky click-popup that hover/leave should not
  // touch. Reset to false when the popup is dismissed via close button or
  // navigated away. Lets the rich /vessels popup survive the mouseleave that
  // fires the moment the cursor moves off the dot to read it.
  const popupStickyRef = useRef<boolean>(false);
  const fleetRef = useRef<LiveFleetVessel[]>(props.initialFleet ?? []);
  const ambientRef = useRef<AmbientPosition[]>(props.initialAmbient ?? []);
  const flagsRequestedRef = useRef<Set<string>>(new Set());
  const styleModeRef = useRef<StyleMode>(typeof window !== "undefined" ? getInitialStyle() : "map");

  // Refs for handlers/props that the long-lived map listeners need to read
  // without going stale. The mount effect captures these refs once; the
  // callbacks dereference at fire time so the user always gets the latest.
  const onSelectVesselRef = useRef(props.onSelectVessel);
  useEffect(() => { onSelectVesselRef.current = props.onSelectVessel; }, [props.onSelectVessel]);
  const clickActionRef = useRef(props.clickAction ?? "select");
  useEffect(() => { clickActionRef.current = props.clickAction ?? "select"; }, [props.clickAction]);
  const localeRef = useRef(props.locale);
  useEffect(() => { localeRef.current = props.locale; }, [props.locale]);

  // -------- GeoJSON builders --------

  const buildVesselsGeoJson = useCallback(() => {
    const features = fleetRef.current
      .filter(
        (v) =>
          v.last_position &&
          v.last_position.lat != null &&
          v.last_position.lon != null &&
          v.position_source !== "home_port",
      )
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
          last_seen: v.last_seen ?? pos.ts ?? "",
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

  // Home-port markers - vessels with no AIS, anchored to their last known
  // port. Rendered as a grey hollow ring so journalists never confuse them
  // with a live ping. Click opens a popup that explicitly says "no AIS".
  const buildHomePortsGeoJson = useCallback(() => {
    const features = fleetRef.current
      .filter(
        (v) =>
          v.position_source === "home_port" &&
          v.last_position &&
          v.last_position.lat != null &&
          v.last_position.lon != null,
      )
      .map((v) => {
        const pos = v.last_position!;
        const a2 = flagAlpha2(v.flag);
        return {
          type: "Feature" as const,
          geometry: { type: "Point" as const, coordinates: [pos.lon, pos.lat] },
          properties: {
            slug: v.slug,
            name: v.name,
            flag: v.flag ?? "",
            flag_a2: a2,
            severity: v.severity || "UNKNOWN",
            port_name: pos.port_name ?? "",
            port_country: pos.port_country ?? "",
            port_note: pos.port_note ?? "",
          },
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
    const portSrc = map.getSource("home-ports") as { setData?: (d: unknown) => void } | undefined;
    portSrc?.setData?.(buildHomePortsGeoJson());
  }, [buildVesselsGeoJson, buildHomePortsGeoJson]);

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

    // NASA GIBS true-colour overlay - installed BEFORE data layers so it
    // sits below dots/zones/labels in the render stack. Visible only when
    // the showNasa prop is on; opacity is driven by nasaOpacity (default
    // 0.6 to keep dot/zone overlays readable).
    const nasaOpacity =
      typeof props.nasaOpacity === "number"
        ? Math.max(0, Math.min(1, props.nasaOpacity))
        : 0.6;
    if (!map.getSource("nasa-gibs")) {
      map.addSource("nasa-gibs", {
        type: "raster",
        tiles: [NASA_GIBS_TILE_TEMPLATE(nasaDefaultDate())],
        tileSize: 256,
        maxzoom: 9,
        attribution:
          "Imagery: NASA EOSDIS GIBS (VIIRS / NOAA-20)",
      });
      map.addLayer({
        id: "nasa-gibs",
        type: "raster",
        source: "nasa-gibs",
        layout: { visibility: props.showNasa ? "visible" : "none" },
        paint: { "raster-opacity": nasaOpacity },
      });
    }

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
    // the dot - MapLibre draws layers in declaration order).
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
        const f = e.features[0];
        const slug = String(f.properties?.slug || "");
        if (clickActionRef.current === "popup") {
          const name = escapeHtml(String(f.properties?.name || (localeRef.current === "fr" ? "Navire" : "Vessel")));
          const sev = String(f.properties?.severity || "UNKNOWN");
          const color = String(f.properties?.color || "#6b7a8c");
          const flagA2 = String(f.properties?.flag_a2 || "XX");
          const ts = String(f.properties?.last_seen || "");
          const lat = e.lngLat.lat;
          const lon = e.lngLat.lng;
          const isFr = localeRef.current === "fr";
          const dossierLabel = isFr ? "Voir le dossier ↗" : "Open dossier ↗";
          const tsLabel = isFr ? "Vu" : "Seen";
          const flagImg =
            flagA2 && flagA2 !== "XX"
              ? `<img src="https://flagcdn.com/w20/${flagA2.toLowerCase()}.png" width="20" height="13" style="vertical-align:-2px;border-radius:2px;margin-right:6px" alt=""/>`
              : "";
          const tsBlock = ts
            ? `<div style="opacity:0.7;font-size:11px;margin-top:4px">${tsLabel} ${escapeHtml(
                new Date(ts).toLocaleString(isFr ? "fr-FR" : "en-GB", {
                  timeZone: "UTC",
                  dateStyle: "medium",
                  timeStyle: "short",
                }),
              )} UTC</div>`
            : "";
          const dossierUrl = `/${localeRef.current}/vessels/${encodeURIComponent(slug)}`;
          const html =
            `<div style="font-family:sans-serif;font-size:12px;color:#e3ecf6;min-width:180px">` +
            `<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">${flagImg}<strong>${name}</strong></div>` +
            `<div><span style="display:inline-block;padding:1px 6px;border-radius:4px;background:${color}22;color:${color};font-weight:600;font-size:11px">${sev}</span></div>` +
            `<div style="opacity:0.7;font-size:11px;margin-top:4px;font-family:ui-monospace,monospace">${lat.toFixed(3)}°, ${lon.toFixed(3)}°</div>` +
            tsBlock +
            (slug
              ? `<a href="${dossierUrl}" style="display:inline-block;margin-top:8px;color:#5ec8ff;text-decoration:none;font-size:11px;font-weight:600">${dossierLabel}</a>`
              : "");
          if (popupRef.current) popupRef.current.remove();
          void import("maplibre-gl").then(({ Popup }) => {
            const m = mapRef.current;
            if (!m) return;
            const popup = new Popup({
              closeButton: true,
              closeOnClick: false,
              maxWidth: "260px",
            })
              .setLngLat(e.lngLat)
              .setHTML(html)
              .addTo(m);
            popup.on("close", () => {
              popupStickyRef.current = false;
              popupRef.current = null;
            });
            popupRef.current = popup;
            popupStickyRef.current = true;
          });
          return;
        }
        onSelectVesselRef.current?.(slug || null);
      });

      map.on("mouseenter", "vessels-dot", (e) => {
        map.getCanvas().style.cursor = "pointer";
        if (!e.features?.length) return;
        // Don't replace a sticky click-popup with a hover preview.
        if (popupStickyRef.current) return;
        const f = e.features[0];
        const name = escapeHtml(String(f.properties?.name || (localeRef.current === "fr" ? "Navire" : "Vessel")));
        const sev = String(f.properties?.severity || "UNKNOWN");
        if (popupRef.current) popupRef.current.remove();
        void import("maplibre-gl").then(({ Popup }) => {
          const m = mapRef.current;
          if (!m) return;
          // Recheck - a click during the dynamic-import await may have made
          // a sticky popup we shouldn't clobber.
          if (popupStickyRef.current) return;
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
        if (popupStickyRef.current) return;
        if (popupRef.current) {
          popupRef.current.remove();
          popupRef.current = null;
        }
      });
    }

    // Home-port markers - vessels with no AIS, anchored to last known
    // public-record port. Visually distinct (grey hollow ring + flag) so
    // the journalist never confuses these with a live AIS ping.
    if (!map.getSource("home-ports")) {
      map.addSource("home-ports", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "home-ports-ring",
        type: "circle",
        source: "home-ports",
        paint: {
          "circle-radius": 9,
          "circle-color": "transparent",
          "circle-stroke-color": "#9aa5b6",
          "circle-stroke-width": 2,
          "circle-stroke-opacity": 0.9,
        },
      });
      map.addLayer({
        id: "home-ports-dot",
        type: "circle",
        source: "home-ports",
        paint: {
          "circle-radius": 4.5,
          "circle-color": "#6b7a8c",
          "circle-stroke-color": "#0b0e13",
          "circle-stroke-width": 1.0,
          "circle-opacity": 0.95,
        },
      });
      map.addLayer({
        id: "home-ports-flag",
        type: "symbol",
        source: "home-ports",
        layout: {
          "icon-image": ["coalesce",
            ["image", ["concat", "flag-", ["get", "flag_a2"]]],
            ["image", "flag-XX"],
          ],
          "icon-size": 0.7,
          "icon-offset": [0, -22],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
        paint: { "icon-opacity": 0.65 },
      });

      map.on("click", "home-ports-dot", (e) => {
        if (!e.features?.length) return;
        const f = e.features[0];
        const slug = String(f.properties?.slug || "");
        const name = escapeHtml(String(f.properties?.name || (localeRef.current === "fr" ? "Navire" : "Vessel")));
        const flagA2 = String(f.properties?.flag_a2 || "XX");
        const portName = String(f.properties?.port_name || "");
        const portCountry = String(f.properties?.port_country || "");
        const portNote = String(f.properties?.port_note || "");
        const isFr = localeRef.current === "fr";
        const dossierLabel = isFr ? "Voir le dossier ↗" : "Open dossier ↗";
        const noAisLabel = isFr ? "Pas de signal AIS" : "No AIS signal";
        const lastKnownLabel = isFr ? "Dernier port connu" : "Last known port";
        const flagImg =
          flagA2 && flagA2 !== "XX"
            ? `<img src="https://flagcdn.com/w20/${flagA2.toLowerCase()}.png" width="20" height="13" style="vertical-align:-2px;border-radius:2px;margin-right:6px" alt=""/>`
            : "";
        const portLine = portName
          ? `<div style="font-size:11px;margin-top:4px"><strong>${escapeHtml(portName)}</strong>${portCountry ? `, ${escapeHtml(portCountry)}` : ""}</div>`
          : "";
        const noteLine = portNote
          ? `<div style="opacity:0.65;font-size:11px;margin-top:3px;line-height:1.4">${escapeHtml(portNote)}</div>`
          : "";
        const dossierUrl = `/${localeRef.current}/vessels/${encodeURIComponent(slug)}`;
        const html =
          `<div style="font-family:sans-serif;font-size:12px;color:#e3ecf6;min-width:200px">` +
          `<div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">${flagImg}<strong>${name}</strong></div>` +
          `<div style="display:inline-block;padding:1px 6px;border-radius:4px;background:#9aa5b622;color:#9aa5b6;font-weight:600;font-size:10px;letter-spacing:0.04em;text-transform:uppercase">${noAisLabel}</div>` +
          `<div style="opacity:0.7;font-size:10px;letter-spacing:0.04em;text-transform:uppercase;margin-top:6px;font-family:ui-monospace,monospace">${lastKnownLabel}</div>` +
          portLine +
          noteLine +
          (slug
            ? `<a href="${dossierUrl}" style="display:inline-block;margin-top:8px;color:#5ec8ff;text-decoration:none;font-size:11px;font-weight:600">${dossierLabel}</a>`
            : "") +
          `</div>`;
        if (popupRef.current) popupRef.current.remove();
        void import("maplibre-gl").then(({ Popup }) => {
          const m = mapRef.current;
          if (!m) return;
          const popup = new Popup({
            closeButton: true,
            closeOnClick: false,
            maxWidth: "260px",
          })
            .setLngLat(e.lngLat)
            .setHTML(html)
            .addTo(m);
          popup.on("close", () => {
            popupStickyRef.current = false;
            popupRef.current = null;
          });
          popupRef.current = popup;
          popupStickyRef.current = true;
        });
      });

      map.on("mouseenter", "home-ports-dot", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "home-ports-dot", () => {
        map.getCanvas().style.cursor = "";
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

    // NASA FIRMS thermal hot-spots - square markers (deliberately distinct
    // from the round vessel and ambient dots). Colour-graded by age: bright
    // orange for the freshest pass, dimming towards rust for the oldest.
    if (!map.getSource("firms")) {
      map.addSource("firms", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "firms-glow",
        type: "circle",
        source: "firms",
        layout: { visibility: props.showFirms ? "visible" : "none" },
        paint: {
          // Bigger halo for fresher detections, dampened by age.
          "circle-radius": [
            "interpolate", ["linear"], ["get", "age_h"],
            0, 14,
            24, 11,
            72, 8,
            120, 6,
          ],
          "circle-color": "#ff7a1a",
          "circle-opacity": [
            "interpolate", ["linear"], ["get", "age_h"],
            0, 0.45,
            120, 0.10,
          ],
          "circle-stroke-width": 0,
        },
      });
      map.addLayer({
        id: "firms-dot",
        type: "circle",
        source: "firms",
        layout: { visibility: props.showFirms ? "visible" : "none" },
        paint: {
          "circle-radius": 4,
          "circle-color": [
            "interpolate", ["linear"], ["get", "age_h"],
            0, "#ffeb3b",     // fresh: yellow-white
            12, "#ff9800",    // < ½d: orange
            48, "#ff5722",    // < 2d: red-orange
            120, "#9b3a16",   // tail end: rust
          ],
          "circle-stroke-color": "#0b0e13",
          "circle-stroke-width": 1.0,
          "circle-opacity": 0.95,
        },
      });

      // Tooltip on hover - coords + acquisition time + FRP. We deliberately
      // never imply a vessel name, since FIRMS gives us *a hot spot*, not
      // an identified vessel. Calling it more would be unscientific.
      map.on("mouseenter", "firms-dot", (e) => {
        map.getCanvas().style.cursor = "pointer";
        if (!e.features?.length) return;
        if (popupStickyRef.current) return;
        const f = e.features[0];
        const lat = Number(f.properties?.lat ?? 0);
        const lon = Number(f.properties?.lon ?? 0);
        const ts = String(f.properties?.ts ?? "");
        const frp = f.properties?.frp;
        const dn = String(f.properties?.daynight ?? "?");
        const isFr = localeRef.current === "fr";
        const titleLabel = isFr ? "Anomalie thermique FIRMS" : "FIRMS thermal anomaly";
        const tsBlock = ts
          ? new Date(ts).toLocaleString(isFr ? "fr-FR" : "en-GB", {
              timeZone: "UTC",
              dateStyle: "medium",
              timeStyle: "short",
            }) + " UTC"
          : "-";
        const frpLine =
          frp != null && frp !== ""
            ? `<div style="font-family:ui-monospace,monospace;font-size:11px;opacity:0.75">FRP ${Number(frp).toFixed(2)} MW · ${dn === "N" ? (isFr ? "nuit" : "night") : dn === "D" ? (isFr ? "jour" : "day") : "?"}</div>`
            : "";
        if (popupRef.current) popupRef.current.remove();
        void import("maplibre-gl").then(({ Popup }) => {
          const m = mapRef.current;
          if (!m) return;
          if (popupStickyRef.current) return;
          popupRef.current = new Popup({
            closeButton: false,
            closeOnClick: false,
            maxWidth: "240px",
          })
            .setLngLat(e.lngLat)
            .setHTML(
              `<div style="font-family:sans-serif;font-size:12px;color:#e3ecf6">` +
              `<div style="font-weight:600;color:#ff9800;margin-bottom:2px">${titleLabel}</div>` +
              `<div style="font-family:ui-monospace,monospace;font-size:11px">${lat.toFixed(3)}°, ${lon.toFixed(3)}°</div>` +
              `<div style="opacity:0.7;font-size:11px;margin-top:2px">${tsBlock}</div>` +
              frpLine +
              `</div>`,
            )
            .addTo(m);
        });
      });

      map.on("mouseleave", "firms-dot", () => {
        map.getCanvas().style.cursor = "";
        if (popupStickyRef.current) return;
        if (popupRef.current) {
          popupRef.current.remove();
          popupRef.current = null;
        }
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
    props.showFirms,
    props.showNasa,
    props.nasaOpacity,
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
    } catch { /* silent - zones are non-critical for boot */ }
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
      props.onAmbientCount?.(props.initialAmbient.length);
      return;
    }
    // 24h is too tight when the AIS feed is quiet - the rest of /api/vessels
    // already serves last-known positions up to a week old. Match that window
    // so toggling Ambient on a quiet day surfaces something useful instead
    // of a silent zero.
    const fetchWindow = async (hours: number) => {
      const res = await fetch(
        `${props.apiBase}/api/positions/in-zone?zone=convention_area&hours=${hours}&exclude_fleet=true`,
        { cache: "no-store" },
      );
      if (!res.ok) return null;
      const data = (await res.json()) as { positions: AmbientPosition[] };
      return data.positions || [];
    };
    try {
      // Try the live 24h window first; widen to 7 days if the feed has been
      // quiet so the toggle is never a dead end.
      let positions = await fetchWindow(24);
      if (positions !== null && positions.length === 0) {
        const stale = await fetchWindow(168);
        if (stale !== null) positions = stale;
      }
      if (positions === null) return;
      ambientRef.current = positions;
      refreshAmbientSource();
      props.onAmbientCount?.(positions.length);
    } catch { /* silent */ }
  }, [props.apiBase, props.showAmbient, props.initialAmbient, refreshAmbientSource]);

  // -------- FIRMS thermal hot-spot fetch --------

  const fetchFirms = useCallback(async () => {
    if (!props.showFirms) return;
    const map = mapRef.current;
    if (!map) return;
    try {
      const res = await fetch(`${props.apiBase}/api/firms/recent?days=5`, {
        cache: "no-store",
        headers: { accept: "application/json" },
      });
      if (!res.ok) {
        props.onFirmsCount?.(0, false);
        return;
      }
      const data = (await res.json()) as {
        configured: boolean;
        count: number;
        detections: Array<{
          lat: number;
          lon: number;
          ts: string;
          frp: number | null;
          daynight: string;
          confidence: string;
        }>;
      };
      const now = Date.now();
      const fc = {
        type: "FeatureCollection" as const,
        features: (data.detections || [])
          .filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lon))
          .map((d) => {
            const t = d.ts ? Date.parse(d.ts) : NaN;
            const ageH = Number.isFinite(t) ? Math.max(0, (now - t) / 3_600_000) : 120;
            return {
              type: "Feature" as const,
              geometry: { type: "Point" as const, coordinates: [d.lon, d.lat] },
              properties: {
                lat: d.lat,
                lon: d.lon,
                ts: d.ts,
                age_h: ageH,
                frp: d.frp ?? null,
                daynight: d.daynight,
                confidence: d.confidence,
              },
            };
          }),
      };
      const src = map.getSource("firms") as { setData?: (d: unknown) => void } | undefined;
      src?.setData?.(fc);
      props.onFirmsCount?.(data.count ?? fc.features.length, !!data.configured);
    } catch {
      props.onFirmsCount?.(0, false);
    }
  }, [props.apiBase, props.showFirms, props.onFirmsCount]);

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
      // FIRMS source data is dropped with the style - refetch if the layer
      // is visible.
      if (props.showFirms) void fetchFirms();
    });
  }, [installAllLayers, loadZones, refreshVesselsSource, refreshAmbientSource, refreshSelectedHalo, props.showFirms, fetchFirms]);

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
      localizeNavigationControl(map.getContainer(), props.locale);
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
        if (props.showFirms) void fetchFirms();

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
    if (map?.getLayer("nasa-gibs")) {
      map.setLayoutProperty(
        "nasa-gibs",
        "visibility",
        props.showNasa ? "visible" : "none",
      );
    }
  }, [props.showNasa]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer("nasa-gibs") && typeof props.nasaOpacity === "number") {
      const clamped = Math.max(0, Math.min(1, props.nasaOpacity));
      map.setPaintProperty("nasa-gibs", "raster-opacity", clamped);
    }
  }, [props.nasaOpacity]);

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
    const map = mapRef.current;
    const visible = props.showFirms ? "visible" : "none";
    for (const layerId of ["firms-glow", "firms-dot"]) {
      if (map?.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", visible);
    }
    if (props.showFirms) void fetchFirms();
  }, [props.showFirms, fetchFirms]);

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
