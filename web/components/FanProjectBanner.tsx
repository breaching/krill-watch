import Link from "next/link";
import type { Locale } from "@/lib/i18n";

const STRINGS = {
  fr: {
    badge: "Projet de fan",
    body:
      "krill-watch est un projet personnel construit par un sympathisant de la Captain Paul Watson Foundation et de Sea Shepherd. Aucune affiliation officielle.",
    cta: "Pourquoi cet outil",
  },
  en: {
    badge: "Fan project",
    body:
      "krill-watch is a personal project built by a supporter of the Captain Paul Watson Foundation and Sea Shepherd. No official affiliation.",
    cta: "Why this tool",
  },
} as const;

export function FanProjectBanner({ locale }: { locale: Locale }) {
  const t = STRINGS[locale];
  return (
    <div
      role="note"
      aria-label={t.badge}
      className="border-b border-[color:var(--color-border)] bg-[color:var(--color-surface)]/60 text-xs text-[color:var(--color-text-muted)]"
    >
      <div className="mx-auto max-w-6xl px-5 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider text-[color:var(--color-accent)]">
          <span aria-hidden="true">★</span>
          {t.badge}
        </span>
        <span className="leading-snug">{t.body}</span>
        <Link
          href={`/${locale}/about`}
          className="ml-auto whitespace-nowrap font-mono uppercase tracking-wider hover:text-[color:var(--color-text)]"
        >
          {t.cta} →
        </Link>
      </div>
    </div>
  );
}

export default FanProjectBanner;
