"use client";

import * as React from "react";
import { VesselDrawer } from "./VesselDrawer";

type Locale = "fr" | "en";

type Props = {
  slug: string | null;
  apiBase: string;
  onClose: () => void;
  onAlertClick?: (lat: number, lon: number) => void;
  locale: Locale;
};

// Mobile wrapper for VesselDrawer. The shared <Drawer> primitive already
// caps width at 100vw, so the drawer naturally fills the screen. This
// component lives mainly to (a) bump the z-index above the BottomSheet,
// and (b) give a clean home for any future swipe-to-back gesture without
// touching VesselDrawer (file-owned by P1-T04).
export function MobileVesselDrawer(props: Props) {
  return (
    <div className="contents [&_.fixed]:z-50">
      <VesselDrawer {...props} />
    </div>
  );
}

export default MobileVesselDrawer;
