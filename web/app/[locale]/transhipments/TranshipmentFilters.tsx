"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type Dict } from "@/lib/i18n";

const DAY_KEYS = [7, 14, 30] as const;
type DayKey = (typeof DAY_KEYS)[number];

const TIER_KEYS = ["", "FLAGGED", "CRITICAL"] as const;
type TierKey = (typeof TIER_KEYS)[number];

export function TranshipmentFilters({
  days,
  tier,
  labels,
}: {
  days: DayKey;
  tier: TierKey;
  labels: Dict["transhipmentsPage"];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const setParam = (key: string, value: string | null) => {
    const sp = new URLSearchParams(params.toString());
    if (value === null || value === "") sp.delete(key);
    else sp.set(key, value);
    router.replace(`${pathname}${sp.toString() ? `?${sp.toString()}` : ""}`, { scroll: false });
  };

  const dayLabel = (d: DayKey) =>
    d === 7 ? labels.days7 : d === 14 ? labels.days14 : labels.days30;
  const tierLabel = (t: TierKey) =>
    t === "" ? labels.tierAll : t === "FLAGGED" ? labels.tierFlagged : labels.tierCritical;

  return (
    <div className="flex items-center gap-4 flex-wrap">
      <div className="inline-flex items-center gap-1 border border-[color:var(--color-border)] rounded-md p-1">
        <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] px-2">
          {labels.daysLabel}
        </span>
        {DAY_KEYS.map((d) => {
          const active = d === days;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setParam("days", String(d))}
              aria-pressed={active}
              className={
                active
                  ? "px-3 py-1 text-xs font-mono uppercase tracking-wider rounded bg-[color:var(--color-accent)] text-[color:var(--color-bg)]"
                  : "px-3 py-1 text-xs font-mono uppercase tracking-wider rounded text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
              }
            >
              {dayLabel(d)}
            </button>
          );
        })}
      </div>

      <div className="inline-flex items-center gap-1 border border-[color:var(--color-border)] rounded-md p-1">
        <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] px-2">
          {labels.tierLabel}
        </span>
        {TIER_KEYS.map((tk) => {
          const active = tk === tier;
          return (
            <button
              key={tk || "all"}
              type="button"
              onClick={() => setParam("tier", tk || null)}
              aria-pressed={active}
              className={
                active
                  ? "px-3 py-1 text-xs font-mono uppercase tracking-wider rounded bg-[color:var(--color-accent)] text-[color:var(--color-bg)]"
                  : "px-3 py-1 text-xs font-mono uppercase tracking-wider rounded text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
              }
            >
              {tierLabel(tk)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
