"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { RANGE_ORDER, type TimelineRange } from "@/lib/timeline-state";

type Props = {
  value: TimelineRange;
  onChange: (next: TimelineRange) => void;
  labels: Record<TimelineRange, string>;
  className?: string;
  compact?: boolean; // when true, render a native <select> for mobile
  ariaLabel?: string;
};

export function TimelineRangeSelector({
  value,
  onChange,
  labels,
  className,
  compact = false,
  ariaLabel,
}: Props) {
  if (compact) {
    return (
      <select
        aria-label={ariaLabel ?? "range"}
        value={value}
        onChange={(e) => onChange(e.target.value as TimelineRange)}
        className={cn(
          "text-xs font-mono uppercase tracking-wider bg-[color:var(--color-bg)] border border-[color:var(--color-border)] rounded-md px-2 py-1.5",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)]",
          className,
        )}
      >
        {RANGE_ORDER.map((r) => (
          <option key={r} value={r}>
            {labels[r]}
          </option>
        ))}
      </select>
    );
  }

  return (
    <div role="tablist" aria-label={ariaLabel} className={cn("flex gap-1.5", className)}>
      {RANGE_ORDER.map((r) => {
        const active = r === value;
        return (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(r)}
            className={cn(
              "text-xs font-mono uppercase tracking-wider px-2.5 py-1 rounded-full border transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--color-bg)]",
              active
                ? "border-[color:var(--color-accent)] text-[color:var(--color-accent)] bg-[color-mix(in_srgb,var(--color-accent)_8%,transparent)]"
                : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] hover:border-[color:var(--color-text-muted)]",
            )}
          >
            {labels[r]}
          </button>
        );
      })}
    </div>
  );
}

export default TimelineRangeSelector;
