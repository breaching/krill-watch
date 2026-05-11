"use client";

import * as React from "react";
import type { Map as MaplibreMap } from "maplibre-gl";
import type { VesselHistory } from "@/lib/trail-types";
import {
  addTrailLayers,
  removeTrailLayers,
  setTrailData,
  setTrailVisibility,
} from "@/components/map/layers/trailLayers";

type Props = {
  // Map ref injected by the parent (e.g. <LiveTrackerMap> or P2-T04's
  // vessel-page map). Null while the map is still booting; we wait for
  // it to land before adding any layers.
  map: MaplibreMap | null;
  history: VesselHistory | null;
  visible?: boolean;
};

// Headless helper. Owns the lifecycle of the trail layers but renders no
// DOM. Safe to mount alongside live position layers; layer ids are
// namespaced so they won't collide.
export function VesselTrail({ map, history, visible = true }: Props) {
  React.useEffect(() => {
    if (!map) return;
    // The parent map may still be in the middle of a setStyle() reload
    // (satellite toggle from T02). Defer adding layers until the next
    // style.load event in that case.
    const apply = () => {
      addTrailLayers(map);
      setTrailData(map, history);
      setTrailVisibility(map, visible);
    };
    if (map.isStyleLoaded()) {
      apply();
    } else {
      map.once("style.load", apply);
    }
    return () => {
      // Don't remove layers on every prop change - only on full unmount.
    };
  }, [map, history, visible]);

  // Cleanup only when the component unmounts entirely, so prop-driven
  // re-runs of the effect above stay cheap.
  React.useEffect(() => {
    if (!map) return undefined;
    return () => {
      try {
        removeTrailLayers(map);
      } catch {
        // map may already be destroyed by parent - that's fine, layers
        // disappear with it.
      }
    };
  }, [map]);

  return null;
}

export default VesselTrail;
