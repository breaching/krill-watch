"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { getDict, type Locale } from "@/lib/i18n";

const STATUSES = ["all", "uses", "supplies", "dropped", "free"] as const;

export function BrandFilters({
  locale,
  status,
  q,
}: {
  locale: Locale;
  status: string;
  q: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [searchValue, setSearchValue] = useState(q);
  const t = getDict(locale).brands;

  const labels: Record<(typeof STATUSES)[number], string> = {
    all: t.filterAll,
    uses: t.filterUses,
    supplies: t.filterSupplies,
    dropped: t.filterDropped,
    free: t.filterFree,
  };

  function update(next: { status?: string; q?: string }) {
    const params = new URLSearchParams();
    const finalStatus = next.status ?? status;
    const finalQ = next.q ?? searchValue;
    if (finalStatus !== "all") params.set("status", finalStatus);
    if (finalQ) params.set("q", finalQ);
    const qs = params.toString();
    startTransition(() => {
      router.replace(`/${locale}/brands${qs ? `?${qs}` : ""}`);
    });
  }

  return (
    <div className="flex flex-wrap gap-3 items-center">
      <div className="flex gap-2 flex-wrap">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => update({ status: s })}
            className={`text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded-full border transition-colors ${
              s === status
                ? "border-[color:var(--color-accent)] text-[color:var(--color-accent)] bg-[color:var(--color-accent)]/10"
                : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
            }`}
          >
            {labels[s]}
          </button>
        ))}
      </div>
      <form
        className="flex-1 min-w-[200px]"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: searchValue });
        }}
      >
        <input
          type="search"
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          onBlur={() => update({ q: searchValue })}
          placeholder="Aker, Carrefour, MegaRed…"
          className="w-full bg-[color:var(--color-surface)] border border-[color:var(--color-border)] rounded-md px-3 py-1.5 text-sm placeholder:text-[color:var(--color-text-muted)] focus:outline-none focus:border-[color:var(--color-accent)]"
        />
      </form>
    </div>
  );
}
