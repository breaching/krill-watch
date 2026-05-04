"use client";

import * as React from "react";
import { BottomSheet } from "@/components/ui";
import type { VesselSummary } from "@/lib/krill-watch";
import type { LayerVisibility } from "@/lib/live-url-state";
import type { FleetBucket } from "@/lib/fleet-filtering";
import { FleetSidebar } from "./FleetSidebar";

type Locale = "fr" | "en";

type Props = {
  vessels: VesselSummary[];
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
  locale: Locale;
  // The sheet is always rendered when /live mounts on mobile — open is
  // permanently true. The snap state is owned by this component so a vessel
  // selection can collapse it to 10vh without unmounting.
  initialSnap?: number; // index into snapPoints
};

const SNAP_POINTS: Array<`${number}vh`> = ["10vh", "50vh", "90vh"];

export function MobileFiltersSheet({
  vessels,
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
  locale,
  initialSnap = 0,
}: Props) {
  const [snap, setSnap] = React.useState(initialSnap);
  const previousSelected = React.useRef(selectedSlug);

  // When the user selects a vessel from the sheet, collapse to 10vh so the
  // map underneath comes back into view.
  React.useEffect(() => {
    if (selectedSlug && selectedSlug !== previousSelected.current) {
      setSnap(0);
    }
    previousSelected.current = selectedSlug;
  }, [selectedSlug]);

  return (
    <BottomSheet
      open={true}
      snapPoints={SNAP_POINTS}
      initialSnap={snap}
      onSnapChange={setSnap}
      ariaLabel={
        locale === "fr" ? "Filtres et flotte" : "Filters and fleet"
      }
      className="z-30"
    >
      <FleetSidebar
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
        className="h-full md:w-full !w-full !border-r-0"
      />
    </BottomSheet>
  );
}

export default MobileFiltersSheet;
