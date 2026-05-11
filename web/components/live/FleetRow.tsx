"use client";

import * as React from "react";
import { Flag } from "@/components/Flag";
import { cn } from "@/lib/utils";
import { severityHex, type SeverityKey } from "@/lib/tokens";
import type { VesselSummary } from "@/lib/krill-watch";

type Props = {
  vessel: VesselSummary;
  active: boolean;
  onSelect: (slug: string) => void;
  locale?: "fr" | "en";
};

function severityKey(s: string | null | undefined): SeverityKey {
  if (s === "CRITICAL" || s === "SUSPICIOUS" || s === "WATCH" || s === "CPWF" || s === "NORMAL") {
    return s;
  }
  return "UNKNOWN";
}

function formatRelative(
  ts: string | null | undefined,
  locale: "fr" | "en",
): string {
  if (!ts) return locale === "fr" ? "—" : "—";
  const t = Date.parse(ts);
  if (!Number.isFinite(t)) return "—";
  const diffMs = Date.now() - t;
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return locale === "fr" ? "à l'instant" : "just now";
  if (diffMin < 60) return locale === "fr" ? `il y a ${diffMin} min` : `${diffMin} min ago`;
  const diffHour = Math.round(diffMin / 60);
  if (diffHour < 24) return locale === "fr" ? `il y a ${diffHour} h` : `${diffHour} h ago`;
  const diffDay = Math.round(diffHour / 24);
  return locale === "fr" ? `il y a ${diffDay} j` : `${diffDay} d ago`;
}

function formatPosition(
  vessel: VesselSummary,
  locale: "fr" | "en",
): string {
  if (vessel.last_position) {
    const { lat, lon, ts } = vessel.last_position;
    const ago = formatRelative(ts, locale);
    return `${lat.toFixed(2)}, ${lon.toFixed(2)} · ${ago}`;
  }
  if (vessel.imo) return `IMO ${vessel.imo}`;
  if (vessel.mmsi) return `MMSI ${vessel.mmsi}`;
  return "—";
}

export function FleetRow({ vessel, active, onSelect, locale = "fr" }: Props) {
  const sev = severityKey(vessel.severity);
  const color = severityHex[sev];
  const sub = formatPosition(vessel, locale);

  const handleClick = () => onSelect(vessel.slug);
  const handleKey = (e: React.KeyboardEvent<HTMLLIElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(vessel.slug);
    }
  };

  return (
    <li
      role="option"
      aria-selected={active}
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKey}
      className={cn(
        "fleet-row group relative flex items-center gap-3 px-3 py-2 cursor-pointer select-none",
        "border-l-[3px] border-transparent",
        "hover:bg-[color:var(--color-surface-2)]",
        "focus-visible:outline-none focus-visible:bg-[color:var(--color-surface-2)] focus-visible:ring-1 focus-visible:ring-[color:var(--color-accent)] focus-visible:ring-inset",
        active &&
          "bg-[color:var(--color-surface-2)] border-l-[color:var(--color-accent)]",
      )}
    >
      <Flag code={vessel.flag} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block w-2 h-2 rounded-full fleet-pulse"
            style={{ background: color, ["--pulse-color" as string]: color }}
          />
          <span className="text-sm font-semibold truncate">{vessel.name}</span>
        </div>
        <div className="text-[0.7rem] font-mono text-[color:var(--color-text-muted)] truncate">
          {sub}
        </div>
      </div>
      <span
        className="text-[0.6rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border whitespace-nowrap"
        style={{
          color,
          borderColor: `color-mix(in srgb, ${color} 50%, transparent)`,
          background: `color-mix(in srgb, ${color} 10%, transparent)`,
        }}
      >
        {vessel.severity || "UNKNOWN"}
      </span>
      <style>{`
        .fleet-pulse {
          box-shadow: 0 0 0 0 var(--pulse-color);
          animation: fleet-pulse 2s ease-out infinite;
        }
        @keyframes fleet-pulse {
          0%   { box-shadow: 0 0 0 0   color-mix(in srgb, var(--pulse-color) 60%, transparent); }
          70%  { box-shadow: 0 0 0 6px color-mix(in srgb, var(--pulse-color) 0%,  transparent); }
          100% { box-shadow: 0 0 0 0   color-mix(in srgb, var(--pulse-color) 0%,  transparent); }
        }
        @media (prefers-reduced-motion: reduce) {
          .fleet-pulse { animation: none; }
        }
      `}</style>
    </li>
  );
}

export default FleetRow;
