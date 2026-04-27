import { type BrandStatus } from "@/data/brands";
import { getDict, type Locale } from "@/lib/i18n";
import { statusTone } from "@/lib/utils";

export function StatusTag({ status, locale }: { status: BrandStatus; locale: Locale }) {
  const t = getDict(locale).brands;
  const tone = statusTone(status);
  const label = {
    uses: t.statusUses,
    supplies: t.statusSupplies,
    dropped: t.statusDropped,
    free: t.statusFree,
  }[status];

  const dot = {
    danger: "var(--color-danger)",
    warn: "var(--color-warn)",
    good: "var(--color-good)",
    info: "var(--color-info)",
  }[tone];

  return (
    <span className={`tag tag-${tone}`}>
      <span
        className="inline-block w-1.5 h-1.5 rounded-full"
        style={{ background: dot }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
