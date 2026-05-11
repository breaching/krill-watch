"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { LiveTrackerMap, type LiveFleetVessel } from "@/components/map/LiveTrackerMap";
import { FleetSidebar } from "@/components/live/FleetSidebar";
import { VesselDrawer } from "@/components/live/VesselDrawer";
import { LiveStatsOverlay } from "@/components/live/LiveStatsOverlay";
import {
  LiveMobileLayout,
  LiveLayoutSwitch,
} from "@/components/live/LiveMobileLayout";
import {
  liveStateToUrl,
  readLiveState,
  type LayerVisibility,
  type LiveState,
} from "@/lib/live-url-state";
import type { Locale } from "@/lib/i18n";
import type { VesselSummary } from "@/lib/krill-watch";

type Props = {
  locale: Locale;
  apiBase: string;
  initialFleet: LiveFleetVessel[];
  initialVessels: VesselSummary[];
  initialState: LiveState;
};

// Convert a LiveFleetVessel (map shape) into a VesselSummary (sidebar shape).
// Used to keep both surfaces in sync after SSE updates.
function toVesselSummary(v: LiveFleetVessel): VesselSummary {
  return {
    slug: v.slug,
    name: v.name,
    mmsi: v.mmsi,
    imo: null,
    flag: v.flag ?? null,
    severity: v.severity ?? "UNKNOWN",
    current_zones: v.current_zones ?? [],
    last_position: v.last_position
      ? {
          lat: v.last_position.lat,
          lon: v.last_position.lon,
          ts: v.last_position.ts ?? "",
        }
      : null,
    last_seen: v.last_seen ?? null,
    friendly: v.friendly ?? false,
  };
}

export function LivePageClient({
  locale,
  apiBase,
  initialFleet,
  initialVessels,
  initialState,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [state, setState] = React.useState<LiveState>(initialState);
  const [vessels, setVessels] = React.useState<VesselSummary[]>(initialVessels);
  const [fleet] = React.useState<LiveFleetVessel[]>(initialFleet);
  const fleetRef = React.useRef<LiveFleetVessel[]>(initialFleet);

  // Reconcile when search params change (back/forward, deep links).
  React.useEffect(() => {
    const next = readLiveState(searchParams);
    setState((prev) => {
      // Only swap if it actually differs - avoids an infinite render loop.
      if (
        prev.selectedSlug === next.selectedSlug &&
        prev.filter.text === next.filter.text &&
        prev.filter.bucket === next.filter.bucket &&
        prev.layers.graticule === next.layers.graticule &&
        prev.layers.zones === next.layers.zones &&
        prev.layers.d1mpa === next.layers.d1mpa &&
        prev.layers.tracks24h === next.layers.tracks24h &&
        prev.layers.labels === next.layers.labels &&
        prev.layers.firms === next.layers.firms &&
        prev.layers.nasa === next.layers.nasa &&
        Math.abs(prev.nasaOpacity - next.nasaOpacity) < 0.005
      ) {
        return prev;
      }
      return next;
    });
  }, [searchParams]);

  // Push every state change to the URL via shallow replace - keeps the URL
  // shareable but doesn't pollute history with every keystroke.
  const writeUrl = React.useCallback(
    (next: LiveState) => {
      const url = liveStateToUrl(pathname, next);
      router.replace(url, { scroll: false });
    },
    [pathname, router],
  );

  // Pending URL push, applied in an effect so we never call router.replace
  // from inside a setState updater (React would treat that as a setState in
  // render and warn "Cannot update a component while rendering a different
  // component"). Storing the next state in a ref + a counter trigger lets
  // us serialise the URL write to a layout effect, after the state commit.
  const pendingStateRef = React.useRef<LiveState | null>(null);
  const [urlVersion, setUrlVersion] = React.useState(0);

  React.useEffect(() => {
    const pending = pendingStateRef.current;
    if (!pending) return;
    pendingStateRef.current = null;
    writeUrl(pending);
  }, [urlVersion, writeUrl]);

  const updateState = React.useCallback(
    (patch: Partial<LiveState>) => {
      setState((prev) => {
        const next: LiveState = {
          selectedSlug:
            "selectedSlug" in patch ? patch.selectedSlug ?? null : prev.selectedSlug,
          filter: "filter" in patch && patch.filter ? patch.filter : prev.filter,
          layers: "layers" in patch && patch.layers ? patch.layers : prev.layers,
          nasaOpacity:
            "nasaOpacity" in patch && typeof patch.nasaOpacity === "number"
              ? Math.max(0, Math.min(1, patch.nasaOpacity))
              : prev.nasaOpacity,
        };
        pendingStateRef.current = next;
        return next;
      });
      setUrlVersion((n) => n + 1);
    },
    [],
  );

  const handleSelect = React.useCallback(
    (slug: string | null) => {
      updateState({ selectedSlug: slug });
    },
    [updateState],
  );

  const handleLayerChange = React.useCallback(
    (layers: LayerVisibility) => updateState({ layers }),
    [updateState],
  );

  const handleNasaOpacityChange = React.useCallback(
    (next: number) => updateState({ nasaOpacity: next }),
    [updateState],
  );

  const handleSearchChange = React.useCallback(
    (text: string) =>
      updateState({ filter: { ...state.filter, text } }),
    [updateState, state.filter],
  );

  const handleBucketChange = React.useCallback(
    (bucket: import("@/lib/fleet-filtering").FleetBucket) =>
      updateState({ filter: { ...state.filter, bucket } }),
    [updateState, state.filter],
  );

  const handleAlertClick = React.useCallback((lat: number, lon: number) => {
    // P2-T03 will wire this to an imperative flyTo on the map. For now keep
    // the drawer open and surface the click in the console for verification.
    if (typeof window !== "undefined") {
      console.debug("[live] alert click", lat, lon);
    }
  }, []);

  // The sidebar renders from VesselSummary[]; the map renders from
  // LiveFleetVessel[]. The initial fetch already gave us both shapes.
  // Live updates flow into the map via SSE (handled inside LiveTrackerMap).
  // We rebuild VesselSummary[] from the latest fleetRef once per filter
  // change so sidebar counts reflect new severities/zones.
  React.useEffect(() => {
    if (fleetRef.current === fleet) return;
    fleetRef.current = fleet;
    setVessels(fleet.map(toVesselSummary));
  }, [fleet]);

  const desktop = (
    <div className="fixed inset-0 top-[var(--nav-height,56px)] flex bg-[color:var(--color-bg)]">
      <div className="hidden md:block shrink-0 h-full overflow-hidden border-r border-[color:var(--color-border)]">
        <FleetSidebar
          vessels={vessels}
          selectedSlug={state.selectedSlug}
          onSelect={handleSelect}
          layers={state.layers}
          onLayerChange={handleLayerChange}
          nasaOpacity={state.nasaOpacity}
          onNasaOpacityChange={handleNasaOpacityChange}
          searchValue={state.filter.text}
          onSearchChange={handleSearchChange}
          bucket={state.filter.bucket}
          onBucketChange={handleBucketChange}
          locale={locale}
        />
      </div>

      <div className="flex-1 relative min-w-0">
        <LiveTrackerMap
          mode="live"
          apiBase={apiBase}
          initialFleet={initialFleet}
          selectedSlug={state.selectedSlug}
          onSelectVessel={handleSelect}
          showAmbient={false}
          showZones={state.layers.zones}
          showD1MPA={state.layers.d1mpa}
          showGraticule={state.layers.graticule}
          showLabels={state.layers.labels}
          show24hTracks={state.layers.tracks24h}
          showFirms={state.layers.firms}
          showNasa={state.layers.nasa}
          nasaOpacity={state.nasaOpacity}
          locale={locale}
        />
        <LiveStatsOverlay vessels={vessels} locale={locale} />
      </div>

      <VesselDrawer
        slug={state.selectedSlug}
        apiBase={apiBase}
        onClose={() => handleSelect(null)}
        onAlertClick={handleAlertClick}
        locale={locale}
      />
    </div>
  );

  const mobile = (
    <LiveMobileLayout
      vessels={vessels}
      initialFleet={initialFleet}
      selectedSlug={state.selectedSlug}
      onSelect={handleSelect}
      layers={state.layers}
      onLayerChange={handleLayerChange}
      nasaOpacity={state.nasaOpacity}
      onNasaOpacityChange={handleNasaOpacityChange}
      searchValue={state.filter.text}
      onSearchChange={handleSearchChange}
      bucket={state.filter.bucket}
      onBucketChange={handleBucketChange}
      apiBase={apiBase}
      locale={locale}
    />
  );

  return <LiveLayoutSwitch desktop={desktop} mobile={mobile} />;
}

export default LivePageClient;
