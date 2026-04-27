import Link from "next/link";
import { type Brand } from "@/data/brands";
import { getDict, localized, type Locale } from "@/lib/i18n";
import { flagEmoji } from "@/lib/utils";
import { StatusTag } from "./StatusTag";

export function BrandCard({ brand, locale }: { brand: Brand; locale: Locale }) {
  const t = getDict(locale);

  return (
    <Link
      href={`/${locale}/brands/${brand.slug}`}
      className="card p-5 flex flex-col gap-3 transition-colors"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold leading-tight">{brand.name}</h3>
          {brand.parent && (
            <p className="text-xs text-[color:var(--color-text-muted)] mt-0.5">{brand.parent}</p>
          )}
        </div>
        <StatusTag status={brand.status} locale={locale} />
      </div>
      <p className="text-sm text-[color:var(--color-text-muted)] line-clamp-3">
        {localized(brand.summary, locale)}
      </p>
      <div className="flex items-center justify-between mt-auto pt-2">
        <div className="flex items-center gap-1.5 text-xs text-[color:var(--color-text-muted)]">
          {brand.countries.slice(0, 4).map((c) => (
            <span key={c} title={c} className="font-mono">
              {flagEmoji(c)}
            </span>
          ))}
        </div>
        <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-accent)]">
          {brand.status === "uses" || brand.status === "supplies"
            ? t.common.takeAction + " →"
            : t.common.learnMore + " →"}
        </span>
      </div>
    </Link>
  );
}
