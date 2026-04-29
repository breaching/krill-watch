import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/lib/i18n";
import { ContributionForm } from "@/components/contribute/ContributionForm";

const STRINGS = {
  fr: {
    title: "Contribuer",
    lead:
      "Vous avez observé un comportement suspect — un navire en zone protégée, un transbordement, une coupure AIS — ou vous avez un témoignage à partager ? Soumettez votre signalement ci-dessous. Nous le passerons en revue dans les sept jours.",
    privacy:
      "Privacy : nous ne stockons que ce que vous saisissez. Si vous fournissez un email, il reste interne (jamais publié). Aucun cookie de tracking, aucune analytics tierce.",
    limits:
      "Limites : krill-watch publie de l'OSINT, pas des verdicts. Avant publication, chaque contribution est recoupée avec d'autres sources publiques. Les contributions abusives ou diffamatoires sont rejetées.",
  },
  en: {
    title: "Contribute",
    lead:
      "Spotted suspicious behaviour — a vessel in a protected area, a transhipment, an AIS gap — or have a testimony to share? Submit your report below. We'll review it within seven days.",
    privacy:
      "Privacy: we only store what you enter. If you provide an email, it stays internal (never published). No tracking cookies, no third-party analytics.",
    limits:
      "Limits: krill-watch publishes OSINT, not verdicts. Before publication, every contribution is cross-checked against other public sources. Abusive or defamatory submissions are discarded.",
  },
} as const;

export const dynamic = "force-static";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = STRINGS[locale];
  return {
    title: `${t.title} · krill-watch`,
    description: t.lead.slice(0, 200),
    alternates: {
      canonical: `/${locale}/contribuer`,
      languages: {
        fr: "/fr/contribuer",
        en: "/en/contribuer",
      },
    },
  };
}

export default async function ContributePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = STRINGS[typed];

  return (
    <article className="px-5 py-12 max-w-3xl mx-auto">
      <header className="mb-8">
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mb-4">
          {t.title}
        </h1>
        <p className="text-lg text-[color:var(--color-text-muted)] leading-relaxed">
          {t.lead}
        </p>
      </header>

      {/* Privacy + limits notice rendered BEFORE the form so a contributor
          passing on a sensitive tip sees the guarantees before they fill
          anything in. Same copy was previously placed below submit, where
          a journalist working on deadline could miss it entirely. */}
      <aside className="mb-10 grid gap-3 rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-5 text-xs text-[color:var(--color-text-muted)]">
        <p>{t.privacy}</p>
        <p>{t.limits}</p>
      </aside>

      <ContributionForm locale={typed} />
    </article>
  );
}
