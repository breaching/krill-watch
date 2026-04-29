"use client";

import * as React from "react";

export type Breakpoint = "mobile" | "tablet" | "desktop";

const MOBILE_MAX = 767;  // 0..767 = mobile
const TABLET_MAX = 1023; // 768..1023 = tablet, >=1024 = desktop

function read(width: number): Breakpoint {
  if (width <= MOBILE_MAX) return "mobile";
  if (width <= TABLET_MAX) return "tablet";
  return "desktop";
}

// SSR-safe: returns "desktop" on first render so the server tree matches
// the most common viewport. Hydration corrects it via the resize listener.
export function useBreakpoint(): Breakpoint {
  const [bp, setBp] = React.useState<Breakpoint>("desktop");

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => setBp(read(window.innerWidth));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return bp;
}
