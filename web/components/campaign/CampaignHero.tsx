import { CAMPAIGNS, type CampaignSlug } from "@/lib/campaigns";
import type { Locale } from "@/lib/i18n";

type Props = {
  slug: CampaignSlug;
  locale: Locale;
  // Editorial copy comes from web/data/campaigns/<slug>.<locale>.md (P2-T06).
  // For now we accept a pre-resolved payload so the route can render
  // placeholder text while the real MDs are being written.
  copy: {
    tag: string;
    title: string;
    titleAccent?: string | null;
    lead: string;
    metric1?: { label: string; value: string } | null;
    metric2?: { label: string; value: string } | null;
    metric3?: { label: string; value: string } | null;
  };
};

const STRINGS = {
  fr: {
    ctaPrimary: "Voir la flotte",
    ctaSecondary: "Soutenir CPWF",
  },
  en: {
    ctaPrimary: "View the fleet",
    ctaSecondary: "Support CPWF",
  },
} as const;

export function CampaignHero({ slug, locale, copy }: Props) {
  const c = CAMPAIGNS[slug];
  const t = STRINGS[locale];
  return (
    <section
      className="relative overflow-hidden border-b border-[color:var(--color-border)]"
      style={{ background: c.bgGradient }}
    >
      <div className="max-w-6xl mx-auto px-5 py-16 md:py-24">
        <p
          className="inline-flex items-center gap-2 text-[0.7rem] uppercase tracking-[0.16em] font-semibold rounded-full px-3 py-1 border"
          style={{
            color: c.primaryColor,
            borderColor: `color-mix(in srgb, ${c.primaryColor} 40%, transparent)`,
            background: `color-mix(in srgb, ${c.primaryColor} 10%, transparent)`,
            fontFamily: "var(--font-mono)",
          }}
        >
          <span
            aria-hidden="true"
            className="inline-block w-1.5 h-1.5 rounded-full animate-pulse"
            style={{ background: c.primaryColor }}
          />
          {copy.tag}
        </p>
        <h1 className="mt-6 text-4xl md:text-6xl font-bold leading-[1.05] max-w-4xl">
          <span>{copy.title}</span>{" "}
          {copy.titleAccent ? (
            <span style={{ color: c.primaryColor }}>{copy.titleAccent}</span>
          ) : null}
        </h1>
        <p className="mt-6 text-lg max-w-3xl text-[color:var(--color-text)]">
          {copy.lead}
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href={`/${locale}/vessels#${slug}`}
            className="btn btn-primary"
            style={{ background: c.primaryColor, color: "#06080d" }}
          >
            {t.ctaPrimary} →
          </a>
          <a
            href="https://www.paulwatsonfoundation.org/en/donate"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost"
          >
            {t.ctaSecondary}
          </a>
        </div>

        {copy.metric1 || copy.metric2 || copy.metric3 ? (
          <ul className="mt-10 grid grid-cols-3 gap-3 max-w-2xl">
            {[copy.metric1, copy.metric2, copy.metric3]
              .filter(Boolean)
              .map((m, i) => (
                <li
                  key={i}
                  className="rounded-lg border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-3"
                >
                  <div className="text-2xl font-bold" style={{ color: c.primaryColor }}>
                    {m!.value}
                  </div>
                  <div className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mt-0.5">
                    {m!.label}
                  </div>
                </li>
              ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

export default CampaignHero;
