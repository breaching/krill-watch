"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { severityHex, type SeverityKey } from "@/lib/tokens";
import type { TrailEvent } from "@/lib/trail-types";

type Props = {
  position: number; // 0..1, horizontal placement on the timeline
  type: TrailEvent["type"];
  severity?: SeverityKey | null;
  label?: string;
  onClick?: () => void;
  ariaLabel?: string;
};

const TYPE_GLYPH: Record<TrailEvent["type"], string> = {
  ZONE_ENTERED: "▼",
  ZONE_LEFT: "▲",
  AIS_GAP_OPENED: "◆",
  AIS_GAP_CLOSED: "◇",
  SEVERITY_CHANGED: "●",
};

function colorFor(severity?: SeverityKey | null): string {
  if (!severity) return severityHex.UNKNOWN;
  return severityHex[severity] ?? severityHex.UNKNOWN;
}

export function TimelineMarker({
  position,
  type,
  severity,
  label,
  onClick,
  ariaLabel,
}: Props) {
  const left = `${Math.max(0, Math.min(1, position)) * 100}%`;
  const color = colorFor(severity);
  const interactive = !!onClick;
  const content = (
    <span
      className={cn(
        "absolute -top-3 -translate-x-1/2 select-none",
        "text-[10px] leading-none font-mono",
        interactive && "cursor-pointer",
      )}
      style={{ left, color }}
      title={label}
      aria-label={ariaLabel ?? `${type}${label ? `: ${label}` : ""}`}
    >
      {TYPE_GLYPH[type]}
    </span>
  );
  if (!interactive) return content;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "absolute -top-3 -translate-x-1/2 select-none p-0",
        "text-[10px] leading-none font-mono cursor-pointer bg-transparent border-0",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] rounded-sm",
      )}
      style={{ left, color }}
      title={label}
      aria-label={ariaLabel ?? `${type}${label ? `: ${label}` : ""}`}
    >
      {TYPE_GLYPH[type]}
    </button>
  );
}

export default TimelineMarker;
