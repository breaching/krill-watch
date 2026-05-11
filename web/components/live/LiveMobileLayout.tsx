"use client";

import * as React from "react";
import { LiveTrackerMap, type LiveFleetVessel } from "@/components/map/LiveTrackerMap";
import type { VesselSummary } from "@/lib/krill-watch";
import type { LayerVisibility } from "@/lib/live-url-state";
import type { FleetBucket } from "@/lib/fleet-filtering";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { MobileTopBar } from "./MobileTopBar";
import { MobileSatelliteFAB } from "./MobileSatelliteFAB";
import { MobileFiltersSheet } from "./MobileFiltersSheet";
import { MobileVesselDrawer } from "./MobileVesselDrawer";
import { LiveStatsOverlay } from "./LiveStatsOverlay";

type Locale = "fr" | "en";

type Props = {
  vessels: VesselSummary[];
  initialFleet: LiveFleetVessel[];
  selectedSlug: string | null;
  onSelect: (slug: string | null) => void;
  layers: LayerVisibility;
  onLayerChange: (next: LayerVisibility) => void;
  nasaOpacity?: number;
  onNasaOpacityChange?: (next: number) => void;
  searchValue?: string;
  onSearchChange?: (next: string) => void;
  bucket?: FleetBucket;
  onBucketChange?: (next: FleetBucket) => void;
  apiBase: string;
  locale: Locale;
};

// Composite mobile layout: full-screen map underneath, top bar pinned at
// the top, BottomSheet that snaps between 10vh / 50vh / 90vh, FAB to flip
// the basemap, drawer takes over (full-screen) when a vessel is selected.
export function LiveMobileLayout({
  vessels,
  initialFleet,
  selectedSlug,
  onSelect,
  layers,
  onLayerChange,
  nasaOpacity,
  onNasaOpacityChange,
  searchValue,
  onSearchChange,
  bucket,
  onBucketChange,
  apiBase,
  locale,
}: Props) {
  return (
    <div className="fixed inset-0 bg-[color:var(--color-bg)]">
      <MobileTopBar
        visibleCount={vessels.length}
        totalCount={vessels.length}
        onOpenFilters={() => {
          // Open is implicit - the filters sheet is always mounted at 10vh.
          // We could trigger a snap-to-50vh imperatively in a future patch.
          if (typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
          }
        }}
        locale={locale}
      />

      <div className="absolute inset-0 top-14">
        <LiveTrackerMap
          mode="live"
          apiBase={apiBase}
          initialFleet={initialFleet}
          selectedSlug={selectedSlug}
          onSelectVessel={onSelect}
          showAmbient={false}
          showZones={layers.zones}
          showD1MPA={layers.d1mpa}
          showGraticule={layers.graticule}
          showLabels={layers.labels}
          show24hTracks={layers.tracks24h}
          showFirms={layers.firms}
          showNasa={layers.nasa}
          nasaOpacity={nasaOpacity}
          locale={locale}
        />
        {/* Same stats pill as the desktop tracker so mobile users see the
            "AIS FEED QUIET" warning when the freshest position is older
            than 6 h. Without this, the mobile layout silently shows
            "Live: 0" with no explanation. */}
        <LiveStatsOverlay vessels={vessels} locale={locale} />
      </div>

      <MobileSatelliteFAB locale={locale} />

      <MobileFiltersSheet
        vessels={vessels}
        selectedSlug={selectedSlug}
        onSelect={onSelect}
        layers={layers}
        onLayerChange={onLayerChange}
        nasaOpacity={nasaOpacity}
        onNasaOpacityChange={onNasaOpacityChange}
        searchValue={searchValue}
        onSearchChange={onSearchChange}
        bucket={bucket}
        onBucketChange={onBucketChange}
        locale={locale}
      />

      <MobileVesselDrawer
        slug={selectedSlug}
        apiBase={apiBase}
        onClose={() => onSelect(null)}
        locale={locale}
      />
    </div>
  );
}

// Switcher consumed by /live (integration done in P1-T08). Renders the
// mobile layout below 1024px and lets the desktop tree render otherwise.
export function LiveLayoutSwitch({
  desktop,
  mobile,
}: {
  desktop: React.ReactNode;
  mobile: React.ReactNode;
}) {
  const bp = useBreakpoint();
  // Tablets stay on desktop layout per spec ("hybrid: map + sidebar +
  // drawer overlay non fixed"). Mobile-only swap.
  if (bp === "mobile") return <>{mobile}</>;
  return <>{desktop}</>;
}

export default LiveMobileLayout;
