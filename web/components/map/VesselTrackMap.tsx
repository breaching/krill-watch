"use client";

import { useEffect, useRef } from "react";
import maplibregl, { type Map as MapLibreMap, type LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { type Position, type VesselEvent } from "@/lib/krill-watch";
import { eventTone } from "./EventBadge";
import { type Dict } from "@/lib/i18n";

// OpenFreeMap "dark-matter" style — free, no API key, real OSM coastlines
// and labels in a dark palette that matches the krill-watch UI tokens.
// Falls back gracefully if OpenFreeMap is unreachable: the map renders
// blank but markers + polyline still draw on the canvas.
const STYLE_URL = "https://tiles.openfreemap.org/styles/dark-matter";

const TRACK_LAYER_ID = "track-line";
const TRACK_SOURCE_ID = "track-source";
const EVENT_SOURCE_ID = "event-source";
const EVENT_LAYER_ID = "event-points";
const LIVE_LAYER_ID = "live-cursor";
const LIVE_SOURCE_ID = "live-source";

export function VesselTrackMap({
  positions,
  events,
  labels,
  className,
}: {
  positions: Position[];
  events: VesselEvent[];
  labels: Dict["vesselDetail"];
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  // Initialise the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initial: [number, number] = positions.length
      ? [positions[0].lon, positions[0].lat]
      : [-58, -62]; // CCAMLR Subarea 48 default
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: initial,
      zoom: positions.length ? 4 : 3,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "nautical" }), "bottom-left");
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [positions]);

  // Push data into the map after style loads + whenever inputs change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const apply = () => {
      // ---- Track polyline ------------------------------------------------
      const trackGeo: GeoJSON.FeatureCollection<GeoJSON.LineString> = {
        type: "FeatureCollection",
        features:
          positions.length >= 2
            ? [
                {
                  type: "Feature",
                  geometry: {
                    type: "LineString",
                    coordinates: positions.map((p) => [p.lon, p.lat]),
                  },
                  properties: {},
                },
              ]
            : [],
      };
      const existingTrack = map.getSource(TRACK_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (existingTrack) {
        existingTrack.setData(trackGeo);
      } else {
        map.addSource(TRACK_SOURCE_ID, { type: "geojson", data: trackGeo });
        map.addLayer({
          id: TRACK_LAYER_ID,
          type: "line",
          source: TRACK_SOURCE_ID,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#3b82f6",
            "line-width": 2.5,
            "line-opacity": 0.9,
          },
        });
      }

      // ---- Event markers --------------------------------------------------
      const eventGeo: GeoJSON.FeatureCollection<GeoJSON.Point> = {
        type: "FeatureCollection",
        features: events
          .filter((e) => typeof e.lat === "number" && typeof e.lon === "number")
          .map((e) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [e.lon as number, e.lat as number] },
            properties: {
              event_type: e.event_type,
              color: eventTone(e.event_type).color,
              zone_name: e.zone_name ?? "",
              ts: e.ts ?? "",
            },
          })),
      };
      const existingEvents = map.getSource(EVENT_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (existingEvents) {
        existingEvents.setData(eventGeo);
      } else {
        map.addSource(EVENT_SOURCE_ID, { type: "geojson", data: eventGeo });
        map.addLayer({
          id: EVENT_LAYER_ID,
          type: "circle",
          source: EVENT_SOURCE_ID,
          paint: {
            "circle-radius": 6,
            "circle-color": ["get", "color"],
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#0b0c0f",
          },
        });
      }

      // ---- Live cursor (last known position) ------------------------------
      const last = positions.at(-1);
      const liveGeo: GeoJSON.FeatureCollection<GeoJSON.Point> = {
        type: "FeatureCollection",
        features: last
          ? [
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: [last.lon, last.lat] },
                properties: { ts: last.ts ?? "" },
              },
            ]
          : [],
      };
      const existingLive = map.getSource(LIVE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (existingLive) {
        existingLive.setData(liveGeo);
      } else {
        map.addSource(LIVE_SOURCE_ID, { type: "geojson", data: liveGeo });
        map.addLayer({
          id: LIVE_LAYER_ID,
          type: "circle",
          source: LIVE_SOURCE_ID,
          paint: {
            "circle-radius": 9,
            "circle-color": "#22c55e",
            "circle-stroke-width": 2,
            "circle-stroke-color": "#ffffff",
            "circle-opacity": 0.95,
          },
        });
      }

      // ---- Auto-fit bounds ------------------------------------------------
      if (positions.length) {
        const lons = positions.map((p) => p.lon);
        const lats = positions.map((p) => p.lat);
        const bounds: LngLatBoundsLike = [
          [Math.min(...lons), Math.min(...lats)],
          [Math.max(...lons), Math.max(...lats)],
        ];
        map.fitBounds(bounds, { padding: 40, animate: false, maxZoom: 8 });
      }
    };

    if (map.isStyleLoaded()) {
      apply();
    } else {
      map.once("load", apply);
    }
  }, [positions, events]);

  // Click popup on event markers — reads the labels prop captured at render.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handler = (e: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
      const feat = e.features?.[0];
      if (!feat || feat.geometry.type !== "Point") return;
      const props = feat.properties as { event_type?: string; zone_name?: string; ts?: string };
      const tone = eventTone(props.event_type ?? "generic");
      const label = labels.eventTypes[tone.labelKey];
      const tsStr = props.ts ? new Date(props.ts).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—";
      const html =
        `<div style="font-family: Helvetica, Arial, sans-serif; font-size: 12px;">` +
        `<strong>${label}</strong>${props.zone_name ? ` · ${props.zone_name}` : ""}` +
        `<br/><span style="color:#666; font-family: monospace; font-size: 11px;">${tsStr}</span>` +
        `</div>`;
      const coords = (feat.geometry as GeoJSON.Point).coordinates as [number, number];
      new maplibregl.Popup({ closeButton: true, closeOnClick: true })
        .setLngLat(coords)
        .setHTML(html)
        .addTo(map);
    };
    const onLoad = () => {
      if (map.getLayer(EVENT_LAYER_ID)) {
        map.on("click", EVENT_LAYER_ID, handler);
        map.on("mouseenter", EVENT_LAYER_ID, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", EVENT_LAYER_ID, () => (map.getCanvas().style.cursor = ""));
      }
    };
    if (map.isStyleLoaded()) onLoad();
    else map.once("load", onLoad);
    return () => {
      if (map && map.getLayer && map.getLayer(EVENT_LAYER_ID)) {
        map.off("click", EVENT_LAYER_ID, handler);
      }
    };
  }, [labels]);

  if (!positions.length) {
    return (
      <div
        className={`flex items-center justify-center text-sm text-[color:var(--color-text-muted)] ${className ?? ""}`}
        style={{ minHeight: "360px" }}
      >
        {labels.mapEmpty}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`overflow-hidden ${className ?? ""}`}
      aria-label={labels.mapTitle}
    />
  );
}
