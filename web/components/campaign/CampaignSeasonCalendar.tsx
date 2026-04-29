import type { Locale } from "@/lib/i18n";
import { CAMPAIGNS, type CampaignSlug } from "@/lib/campaigns";

type Props = {
  slug: CampaignSlug;
  locale: Locale;
  // Months 1..12 that the campaign considers "high pressure" — fed from
  // editorial MD by P2-T06; placeholder here so the layout shows up empty
  // but valid until then.
  activeMonths?: number[];
  caption?: string;
};

const HEADING = {
  fr: { title: "Calendrier saisonnier", monthsShort: "JFMAMJJASOND".split("") },
  en: { title: "Seasonal calendar", monthsShort: "JFMAMJJASOND".split("") },
} as const;

export function CampaignSeasonCalendar({ slug, locale, activeMonths, caption }: Props) {
  const c = CAMPAIGNS[slug];
  const t = HEADING[locale];
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const active = new Set(activeMonths ?? []);

  return (
    <section className="px-5 py-16 max-w-3xl mx-auto">
      <h2 className="text-2xl md:text-3xl font-bold mb-4">{t.title}</h2>
      <div className="rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-4">
        <ol className="grid grid-cols-12 gap-1 font-mono text-[0.7rem] uppercase tracking-wider">
          {months.map((m) => (
            <li
              key={m}
              className="text-center py-2 rounded-sm"
              style={{
                background: active.has(m)
                  ? `color-mix(in srgb, ${c.primaryColor} 35%, transparent)`
                  : "var(--color-surface-2)",
                color: active.has(m)
                  ? "#06080d"
                  : "var(--color-text-muted)",
              }}
              title={`${t.monthsShort[m - 1]}${active.has(m) ? " — active" : ""}`}
            >
              {t.monthsShort[m - 1]}
            </li>
          ))}
        </ol>
        {caption ? (
          <p className="mt-3 text-xs text-[color:var(--color-text-muted)]">
            {caption}
          </p>
        ) : null}
      </div>
    </section>
  );
}

export default CampaignSeasonCalendar;
