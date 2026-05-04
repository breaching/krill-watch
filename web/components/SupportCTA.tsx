import Link from "next/link";
import type { Locale } from "@/lib/i18n";

const STRINGS = {
  fr: {
    label: "Soutenir CPWF",
    bannerLead:
      "Soutenez les missions de terrain de la Captain Paul Watson Foundation.",
    bannerBody:
      "krill-watch est un projet indépendant qui s'inspire du travail de CPWF. La fondation finance les opérations en mer, le matériel d'observation et la veille terrain qui rendent ce type d'enquête possible. Soutenir leurs campagnes, c'est financer ce qui se passe sur l'eau.",
    bannerCta: "Faire un don à CPWF →",
    minimalCta: "Soutenir CPWF →",
  },
  en: {
    label: "Support CPWF",
    bannerLead:
      "Support the Captain Paul Watson Foundation's field campaigns.",
    bannerBody:
      "krill-watch is an independent project inspired by CPWF's work. The foundation funds the at-sea operations, the observation gear and the on-the-ground watch that make this kind of investigation possible. Backing their campaigns is backing what happens on the water.",
    bannerCta: "Donate to CPWF →",
    minimalCta: "Support CPWF →",
  },
} as const;

type Variant = "inline" | "banner" | "minimal";

type Props = {
  variant?: Variant;
  locale: Locale;
  className?: string;
};

function donateUrl(variant: Variant): string {
  const base = "https://paulwatsonfoundation.org/donate";
  const params = new URLSearchParams({
    utm_source: "krill-watch",
    utm_medium: variant,
    utm_campaign: "krill-watch-cta",
  });
  return `${base}?${params.toString()}`;
}

export function SupportCTA({
  variant = "inline",
  locale,
  className = "",
}: Props) {
  const t = STRINGS[locale];
  const href = donateUrl(variant);

  if (variant === "minimal") {
    return (
      <Link
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-1.5 text-sm font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-accent)] ${className}`}
      >
        {t.minimalCta}
      </Link>
    );
  }

  if (variant === "banner") {
    return (
      <aside
        aria-labelledby="support-cta-heading"
        className={`rounded-2xl border border-[color:var(--color-accent)]/40 bg-gradient-to-br from-[color:var(--color-accent)]/10 to-transparent p-6 md:p-8 ${className}`}
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex-1 max-w-2xl">
            <h2
              id="support-cta-heading"
              className="text-lg md:text-xl font-bold tracking-tight mb-2"
            >
              {t.bannerLead}
            </h2>
            <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed">
              {t.bannerBody}
            </p>
          </div>
          <Link
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[color:var(--color-accent)] text-[#06080d] text-sm font-mono uppercase tracking-wider font-bold hover:bg-[color:var(--color-accent-soft)] whitespace-nowrap"
          >
            {t.bannerCta}
          </Link>
        </div>
      </aside>
    );
  }

  // inline
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[color:var(--color-accent)] text-[#06080d] text-sm font-mono uppercase tracking-wider font-bold hover:bg-[color:var(--color-accent-soft)] ${className}`}
    >
      {t.label} →
    </Link>
  );
}

export default SupportCTA;
