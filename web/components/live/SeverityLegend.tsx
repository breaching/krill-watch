"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { severityHex, type SeverityKey } from "@/lib/tokens";

export type SeverityVisibility = Record<SeverityKey, boolean>;

const ORDER: SeverityKey[] = [
  "CRITICAL",
  "SUSPICIOUS",
  "WATCH",
  "CPWF",
  "NORMAL",
  "UNKNOWN",
];

type Props = {
  counts: Partial<Record<SeverityKey, number>>;
  visibility: SeverityVisibility;
  onToggle: (key: SeverityKey, next: boolean) => void;
  labels: Record<SeverityKey, string>;
  className?: string;
  legendTitle: string;
};

export function SeverityLegend({
  counts,
  visibility,
  onToggle,
  labels,
  className,
  legendTitle,
}: Props) {
  return (
    <fieldset
      className={cn(
        "border-0 p-0 m-0 font-mono text-[0.72rem] uppercase tracking-wider",
        className,
      )}
    >
      <legend className="text-[color:var(--color-text-muted)] mb-1.5 px-0">
        {legendTitle}
      </legend>
      <ul className="space-y-1">
        {ORDER.map((key) => {
          const color = severityHex[key];
          const count = counts[key] ?? 0;
          const checked = visibility[key];
          return (
            <li key={key}>
              <label
                className={cn(
                  "flex items-center gap-2 cursor-pointer select-none px-1 py-1 rounded-sm",
                  "hover:bg-[color:var(--color-surface-2)]",
                  !checked && "opacity-55",
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => onToggle(key, e.target.checked)}
                  className="sr-only peer"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-block w-3 h-3 rounded-full border",
                    "peer-focus-visible:ring-2 peer-focus-visible:ring-[color:var(--color-accent)] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[color:var(--color-bg)]",
                  )}
                  style={{
                    background: checked ? color : "transparent",
                    borderColor: color,
                  }}
                />
                <span className="flex-1 text-[color:var(--color-text)]">
                  {labels[key]}
                </span>
                <span className="tabular-nums text-[color:var(--color-text-muted)]">
                  {count}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

export default SeverityLegend;
