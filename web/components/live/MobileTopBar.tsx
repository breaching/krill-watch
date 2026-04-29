"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type Props = {
  visibleCount: number;
  totalCount: number;
  onOpenFilters: () => void;
  locale: "fr" | "en";
  className?: string;
};

const LABELS = {
  fr: { vessels: "navires", openFilters: "Ouvrir les filtres" },
  en: { vessels: "vessels", openFilters: "Open filters" },
} as const;

export function MobileTopBar({
  visibleCount,
  totalCount,
  onOpenFilters,
  locale,
  className,
}: Props) {
  const t = LABELS[locale];
  return (
    <div
      className={cn(
        "fixed top-0 inset-x-0 z-40 h-14 px-3 flex items-center gap-3",
        "bg-[color:var(--color-surface)]/95 backdrop-blur border-b border-[color:var(--color-border)]",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[color:var(--color-accent)]"
        style={{ background: "color-mix(in srgb, var(--color-accent) 12%, transparent)" }}
      >
        ●
      </span>
      <span className="text-sm font-bold text-[color:var(--color-text)]">
        krill-watch
      </span>
      <span className="ml-auto text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] tabular-nums">
        {visibleCount}/{totalCount} {t.vessels}
      </span>
      <button
        type="button"
        onClick={onOpenFilters}
        aria-label={t.openFilters}
        className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[color:var(--color-border)] text-[color:var(--color-text)] hover:border-[color:var(--color-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)]"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        >
          <line x1="3" y1="6" x2="17" y2="6" />
          <line x1="6" y1="10" x2="14" y2="10" />
          <line x1="9" y1="14" x2="11" y2="14" />
        </svg>
      </button>
    </div>
  );
}

export default MobileTopBar;
