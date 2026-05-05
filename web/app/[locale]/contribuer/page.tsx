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
    sensitiveTitle: "Sources sensibles",
    sensitiveBody:
      "Pour un signalement de lanceur d'alerte avec risque physique ou professionnel, ce formulaire web n'est pas la bonne voie. Contactez la Captain Paul Watson Foundation par",
    sensitiveSignal: "Signal",
    sensitiveProtonmail: "protonmail",
    sensitiveAnd: "ou",
    sensitiveContactPage: "leur page contact officielle",
    sensitiveTail: ". Ne saisissez pas d'éléments d'identification personnelle ici.",
  },
  en: {
    title: "Contribute",
    lead:
      "Spotted suspicious behaviour — a vessel in a protected area, a transhipment, an AIS gap — or have a testimony to share? Submit your report below. We'll review it within seven days.",
    privacy:
      "Privacy: we only store what you enter. If you provide an email, it stays internal (never published). No tracking cookies, no third-party analytics.",
    limits:
      "Limits: krill-watch publishes OSINT, not verdicts. Before publication, every contribution is cross-checked against other public sources. Abusive or defamatory submissions are discarded.",
    sensitiveTitle: "Sensitive sources",
    sensitiveBody:
      "For whistleblower reports with physical or professional risk, this web form is not the right channel. Contact the Captain Paul Watson Foundation via",
    sensitiveSignal: "Signal",
    sensitiveProtonmail: "ProtonMail",
    sensitiveAnd: "or",
    sensitiveContactPage: "their official contact page",
    sensitiveTail: ". Do not enter identifying details in this form.",
  },
} as const;

// Foundation channels — kept generic so the link is stable even if Signal /
// ProtonMail addresses rotate. The official contact page is the source of
// truth for the latest secure channels.
const SENSITIVE_LINK = "https://www.cpwf.foundation/contact";

// Render at request time so the root layout reads x-pathname and sets
// the correct <html lang>. `force-static` would prerender once with
// no request and bake `lang="fr"` into the EN build.
export const dynamic = "force-dynamic";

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
    openGraph: {
      images: [{ url: "/api/og/default", width: 1200, height: 630, alt: "krill-watch" }],
    },
    twitter: { card: "summary_large_image", images: ["/api/og/default"] },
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
      <aside className="mb-6 grid gap-3 rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-5 text-xs text-[color:var(--color-text-muted)]">
        <p>{t.privacy}</p>
        <p>{t.limits}</p>
      </aside>

      {/* Whistleblower / high-risk source escape hatch. Public OSINT submission
          flow is unsuitable for sources facing physical or legal jeopardy —
          point them at the Foundation's secure-comms channels before they
          enter anything identifiable here. */}
      <aside
        className="mb-10 rounded-2xl border border-[color:var(--color-warn)]/35 bg-[color:var(--color-warn)]/5 p-5 text-xs text-[color:var(--color-text-muted)]"
        aria-label={t.sensitiveTitle}
      >
        <p className="font-mono uppercase tracking-wider text-[color:var(--color-warn)] mb-2">
          ⚑ {t.sensitiveTitle}
        </p>
        <p className="leading-relaxed">
          {t.sensitiveBody} {t.sensitiveSignal} / {t.sensitiveProtonmail} {t.sensitiveAnd}{" "}
          <a
            href={SENSITIVE_LINK}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-[color:var(--color-accent)] underline hover:no-underline"
          >
            {t.sensitiveContactPage}
          </a>
          {t.sensitiveTail}
        </p>
      </aside>

      <ContributionForm locale={typed} />
    </article>
  );
}
