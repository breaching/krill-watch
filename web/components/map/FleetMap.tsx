"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import maplibregl, { type Map as MapLibreMap, type LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { type FleetVesselSummary, type Severity } from "@/lib/krill-watch";

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark-matter";
const SOURCE_ID = "fleet-positions";
const LAYER_ID = "fleet-circles";
const LABEL_LAYER_ID = "fleet-labels";

const SEVERITY_COLOR: Record<Severity, string> = {
  CRITICAL: "#ff3b6b",
  SUSPICIOUS: "#f5b042",
  WATCH: "#5ec8ff",
  NORMAL: "#2ee5a0",
  UNKNOWN: "#97a2b6",
  CPWF: "#ffe357",
};

const SEVERITY_RADIUS: Record<Severity, number> = {
  CRITICAL: 10,
  SUSPICIOUS: 9,
  WATCH: 7,
  NORMAL: 6,
  UNKNOWN: 5,
  CPWF: 8,
};

export function FleetMap({
  vessels,
  locale,
  className,
}: {
  vessels: FleetVesselSummary[];
  locale: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const router = useRouter();

  // Initialise once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const placed = vessels.filter((v) => v.last_position);
    const center: [number, number] = placed.length
      ? [
          placed.reduce((s, v) => s + (v.last_position!.lon ?? 0), 0) / placed.length,
          placed.reduce((s, v) => s + (v.last_position!.lat ?? 0), 0) / placed.length,
        ]
      : [-58, -62];
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center,
      zoom: placed.length ? 3 : 2,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "nautical" }), "bottom-left");
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [vessels]);

  // Push positions, fit bounds, wire click handler.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const apply = () => {
      const placed = vessels.filter((v) => v.last_position);
      const fc: GeoJSON.FeatureCollection<GeoJSON.Point> = {
        type: "FeatureCollection",
        features: placed.map((v) => {
          const sev = (v.severity || "UNKNOWN") as Severity;
          return {
            type: "Feature",
            geometry: { type: "Point", coordinates: [v.last_position!.lon, v.last_position!.lat] },
            properties: {
              slug: v.slug,
              name: v.name,
              flag: v.flag,
              operator: v.operator,
              severity: sev,
              color: SEVERITY_COLOR[sev] ?? SEVERITY_COLOR.UNKNOWN,
              radius: SEVERITY_RADIUS[sev] ?? 6,
              friendly: v.friendly ? 1 : 0,
            },
          };
        }),
      };

      const existing = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(fc);
      } else {
        map.addSource(SOURCE_ID, { type: "geojson", data: fc });
        map.addLayer({
          id: LAYER_ID,
          type: "circle",
          source: SOURCE_ID,
          paint: {
            "circle-radius": ["get", "radius"],
            "circle-color": ["get", "color"],
            "circle-stroke-width": 2,
            "circle-stroke-color": "#0b0c0f",
            "circle-opacity": 0.95,
          },
        });
        map.addLayer({
          id: LABEL_LAYER_ID,
          type: "symbol",
          source: SOURCE_ID,
          layout: {
            "text-field": ["get", "name"],
            "text-font": ["Noto Sans Regular"],
            "text-size": 11,
            "text-offset": [0, 1.4],
            "text-anchor": "top",
            "text-allow-overlap": false,
            "text-optional": true,
          },
          paint: {
            "text-color": "#e7ecf3",
            "text-halo-color": "#06080d",
            "text-halo-width": 1.5,
          },
        });
      }

      // Fit bounds — but only on first apply (avoid jumping when user pans).
      if (placed.length) {
        const lons = placed.map((v) => v.last_position!.lon);
        const lats = placed.map((v) => v.last_position!.lat);
        const bounds: LngLatBoundsLike = [
          [Math.min(...lons), Math.min(...lats)],
          [Math.max(...lons), Math.max(...lats)],
        ];
        map.fitBounds(bounds, { padding: 60, animate: false, maxZoom: 5 });
      }
    };

    if (map.isStyleLoaded()) apply();
    else map.once("load", apply);
  }, [vessels]);

  // Click → navigate to vessel detail page; hover cursor pointer.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (
      e: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] },
    ) => {
      const feat = e.features?.[0];
      if (!feat) return;
      const props = feat.properties as { slug?: string; friendly?: number };
      if (!props.slug || props.friendly) return; // skip CPWF Bandero
      router.push(`/${locale}/vessels/${props.slug}`);
    };
    const enter = () => (map.getCanvas().style.cursor = "pointer");
    const leave = () => (map.getCanvas().style.cursor = "");

    const wire = () => {
      if (!map.getLayer(LAYER_ID)) return;
      map.on("click", LAYER_ID, handleClick);
      map.on("mouseenter", LAYER_ID, enter);
      map.on("mouseleave", LAYER_ID, leave);
    };
    if (map.isStyleLoaded()) wire();
    else map.once("load", wire);

    return () => {
      if (!map || !map.getLayer || !map.getLayer(LAYER_ID)) return;
      map.off("click", LAYER_ID, handleClick);
      map.off("mouseenter", LAYER_ID, enter);
      map.off("mouseleave", LAYER_ID, leave);
    };
  }, [locale, router]);

  return <div ref={containerRef} className={`overflow-hidden ${className ?? ""}`} />;
}
