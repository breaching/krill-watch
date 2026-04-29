"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { FleetBucket } from "@/lib/fleet-filtering";

type ChipLabels = Record<FleetBucket, string>;

type Props = {
  value: FleetBucket;
  onChange: (next: FleetBucket) => void;
  labels: ChipLabels;
  counts?: Partial<Record<FleetBucket, number>>;
  className?: string;
  ariaLabel?: string;
};

const ORDER: FleetBucket[] = ["all", "at-risk", "live", "in-mpa"];

export function FleetFilters({
  value,
  onChange,
  labels,
  counts,
  className,
  ariaLabel,
}: Props) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel ?? "Fleet filters"}
      className={cn(
        "flex gap-1.5 overflow-x-auto scrollbar-thin pb-1 -mx-1 px-1",
        className,
      )}
    >
      {ORDER.map((bucket) => {
        const active = bucket === value;
        const count = counts?.[bucket];
        return (
          <button
            key={bucket}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(bucket)}
            className={cn(
              "shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider rounded-full border transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--color-bg)]",
              active
                ? "border-[color:var(--color-accent)] text-[color:var(--color-accent)] bg-[color-mix(in_srgb,var(--color-accent)_8%,transparent)]"
                : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] hover:border-[color:var(--color-text-muted)]",
            )}
          >
            <span>{labels[bucket]}</span>
            {typeof count === "number" ? (
              <span
                aria-hidden="true"
                className={cn(
                  "tabular-nums text-[0.65rem]",
                  active
                    ? "text-[color:var(--color-accent)]"
                    : "text-[color:var(--color-text-muted)]",
                )}
              >
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export default FleetFilters;
