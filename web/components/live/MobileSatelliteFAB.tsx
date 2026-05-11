"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type StyleMode = "map" | "satellite";

const STORAGE_KEY = "krill-watch:map-style";

function readStored(): StyleMode {
  if (typeof window === "undefined") return "map";
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "satellite" ? "satellite" : "map";
  } catch {
    return "map";
  }
}

const LABELS = {
  fr: { toMap: "Vue carte", toSat: "Vue satellite" },
  en: { toMap: "Map view", toSat: "Satellite view" },
} as const;

type Props = {
  locale: "fr" | "en";
  onChange?: (next: StyleMode) => void;
  className?: string;
};

// Mobile-only floating action button that toggles the basemap. Reads/writes
// the same localStorage key as the desktop style toggle delivered with T02
// so the choice persists across viewports.
export function MobileSatelliteFAB({ locale, onChange, className }: Props) {
  const [mode, setMode] = React.useState<StyleMode>("map");

  React.useEffect(() => {
    setMode(readStored());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setMode(e.newValue === "satellite" ? "satellite" : "map");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = () => {
    const next: StyleMode = mode === "satellite" ? "map" : "satellite";
    setMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // localStorage blocked - keep behaviour but don't crash.
    }
    onChange?.(next);
  };

  const t = LABELS[locale];
  const label = mode === "satellite" ? t.toMap : t.toSat;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={cn(
        "fixed right-4 z-30 w-14 h-14 rounded-full text-2xl",
        "bg-[color:var(--color-surface)] border border-[color:var(--color-border)] shadow-lg",
        "hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--color-bg)]",
        // Sits above the bottom-sheet's collapsed handle (10vh ≈ 80px on a
        // 800px viewport) - bottom offset = 96px keeps the FAB tappable.
        "bottom-[calc(10vh+16px)]",
        className,
      )}
    >
      <span aria-hidden="true">{mode === "satellite" ? "🗺" : "🛰"}</span>
    </button>
  );
}

export default MobileSatelliteFAB;
