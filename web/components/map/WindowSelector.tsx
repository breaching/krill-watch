"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type WindowKey } from "@/lib/krill-watch";
import { type Dict } from "@/lib/i18n";

const KEYS: WindowKey[] = ["24h", "7d", "30d", "90d"];

export function WindowSelector({
  current,
  labels,
}: {
  current: WindowKey;
  labels: Dict["vesselDetail"];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const labelOf = (k: WindowKey): string =>
    k === "24h" ? labels.window24h
      : k === "7d" ? labels.window7d
      : k === "30d" ? labels.window30d
      : labels.window90d;

  const onPick = (next: WindowKey) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("window", next);
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  return (
    <div className="inline-flex items-center gap-1 border border-[color:var(--color-border)] rounded-md p-1 bg-[color:var(--color-bg)]">
      <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] px-2">
        {labels.windowLabel}
      </span>
      {KEYS.map((k) => {
        const active = k === current;
        return (
          <button
            key={k}
            type="button"
            onClick={() => onPick(k)}
            aria-pressed={active}
            className={
              active
                ? "px-3 py-1 text-xs font-mono uppercase tracking-wider rounded bg-[color:var(--color-accent)] text-[color:var(--color-bg)]"
                : "px-3 py-1 text-xs font-mono uppercase tracking-wider rounded text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
            }
          >
            {labelOf(k)}
          </button>
        );
      })}
    </div>
  );
}
