import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";

// "Mentions légales" - required by French law (Loi pour la confiance dans
// l'économie numérique, art. 6-III) for any site published from France.
// We surface editor info, hosting info, and a contact channel. The maintainer
// can fill in their real contact email at deploy time via env to avoid
// scraping; for now the page falls back to a generic GitHub-issues channel.

// Render at request time so the root layout's `headers().get("x-pathname")`
// reads the real /en or /fr URL - `force-static` would prerender with no
// request context and bake `<html lang="fr">` into the EN build.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isFr = locale === "fr";
  return {
    title: isFr ? "Mentions légales" : "Legal notice",
    description: isFr
      ? "Éditeur, hébergeur et contact du site krill-watch."
      : "Publisher, host and contact for krill-watch.",
    alternates: {
      canonical: `/${locale}/legal`,
      languages: {
        fr: "/fr/legal",
        en: "/en/legal",
        "x-default": "/fr/legal",
      },
    },
    openGraph: {
      images: [{ url: "/api/og/default", width: 1200, height: 630, alt: "krill-watch" }],
    },
    twitter: { card: "summary_large_image", images: ["/api/og/default"] },
  };
}

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_KRILL_CONTACT_EMAIL || "krill-watch@protonmail.com";
const GITHUB_ISSUES = "https://github.com/breaching/krill-watch/issues";

const COPY = {
  fr: {
    title: "Mentions légales",
    intro:
      "Conformément à l'article 6-III de la loi du 21 juin 2004 pour la confiance dans l'économie numérique.",
    editorH: "Éditeur du site",
    editorBody:
      "krill-watch est un projet personnel et indépendant, publié à titre bénévole. Le mainteneur opère sous pseudonyme pour la sécurité du projet et de ses contributeurs (la collecte d'OSINT sur des opérateurs industriels actifs comporte un risque de représailles juridiques ou d'intimidation).",
    editorContact: "Contact du mainteneur :",
    githubLabel: "Issues GitHub (canal préféré)",
    emailLabel: "Email",
    hostH: "Hébergement",
    hostBody:
      "Le site et le service OSINT compagnon sont hébergés par Fly.io (région cdg = Paris). Le code source est miroirisé sur GitHub.com.",
    flyAddress:
      "Fly.io, Inc. - 2261 Market Street #4990, San Francisco, CA 94114, USA - fly.io",
    githubAddress:
      "GitHub, Inc. - 88 Colin P Kelly Jr St, San Francisco, CA 94107, USA - github.com",
    licenseH: "Licence et propriété",
    licenseBody:
      "Le code source est sous GPL-3.0. Les contenus éditoriaux sont sous Creative Commons BY-SA 4.0 sauf mention contraire. Voir les conditions d'utilisation pour les détails.",
    publicationH: "Directeur de la publication",
    publicationBody:
      "Le mainteneur du projet, joignable via les canaux ci-dessus, assume la responsabilité éditoriale du site.",
    backHome: "← Retour à l'accueil",
    seePrivacy: "Voir la politique de confidentialité →",
    seeTerms: "Voir les conditions d'utilisation →",
  },
  en: {
    title: "Legal notice",
    intro:
      "Per article 6-III of the French law of 21 June 2004 on trust in the digital economy (LCEN), which the project complies with as a France-hosted publication.",
    editorH: "Site publisher",
    editorBody:
      "krill-watch is a personal, independent, volunteer-run project. The maintainer operates under a pseudonym for the safety of the project and its contributors - collecting OSINT on active industrial operators carries a non-trivial risk of legal retaliation and intimidation.",
    editorContact: "Maintainer contact:",
    githubLabel: "GitHub Issues (preferred channel)",
    emailLabel: "Email",
    hostH: "Hosting",
    hostBody:
      "The site and companion OSINT service are hosted by Fly.io (cdg = Paris region). Source code is mirrored on GitHub.com.",
    flyAddress:
      "Fly.io, Inc. - 2261 Market Street #4990, San Francisco, CA 94114, USA - fly.io",
    githubAddress:
      "GitHub, Inc. - 88 Colin P Kelly Jr St, San Francisco, CA 94107, USA - github.com",
    licenseH: "License and ownership",
    licenseBody:
      "Source code is GPL-3.0. Editorial content is Creative Commons BY-SA 4.0 unless otherwise noted. See terms of use for details.",
    publicationH: "Editorial director",
    publicationBody:
      "The maintainer of the project, reachable through the channels above, holds editorial responsibility for the site.",
    backHome: "← Back to home",
    seePrivacy: "See the privacy policy →",
    seeTerms: "See the terms of use →",
  },
} as const;

export default async function LegalPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = COPY[typed];

  return (
    <article className="px-5 py-16 max-w-3xl mx-auto">
      <Link
        href={`/${typed}`}
        className="text-sm font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-accent)]"
      >
        {t.backHome}
      </Link>
      <h1 className="mt-6 text-3xl md:text-5xl font-bold tracking-tight">
        {t.title}
      </h1>
      <p className="mt-3 text-sm text-[color:var(--color-text-muted)]">
        {t.intro}
      </p>

      <section className="mt-10">
        <h2 className="text-xl font-bold mb-3">{t.editorH}</h2>
        <p className="leading-relaxed">{t.editorBody}</p>
        <p className="mt-3 leading-relaxed">{t.editorContact}</p>
        <ul className="list-disc pl-6 mt-2 space-y-1.5">
          <li>
            <a
              href={GITHUB_ISSUES}
              target="_blank"
              rel="noreferrer"
              className="text-[color:var(--color-accent)] hover:underline"
            >
              {t.githubLabel} ↗
            </a>
          </li>
          <li>
            {t.emailLabel}:{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-[color:var(--color-accent)] hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
          </li>
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold mb-3">{t.hostH}</h2>
        <p className="leading-relaxed">{t.hostBody}</p>
        <ul className="list-disc pl-6 mt-3 space-y-1.5 text-sm font-mono text-[color:var(--color-text-muted)]">
          <li>{t.flyAddress}</li>
          <li>{t.githubAddress}</li>
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold mb-3">{t.publicationH}</h2>
        <p className="leading-relaxed">{t.publicationBody}</p>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold mb-3">{t.licenseH}</h2>
        <p className="leading-relaxed">{t.licenseBody}</p>
      </section>

      <div className="mt-12 flex flex-wrap gap-4 text-sm font-mono uppercase tracking-wider">
        <Link
          href={`/${typed}/privacy`}
          className="text-[color:var(--color-accent)] hover:underline"
        >
          {t.seePrivacy}
        </Link>
        <Link
          href={`/${typed}/terms`}
          className="text-[color:var(--color-accent)] hover:underline"
        >
          {t.seeTerms}
        </Link>
      </div>
    </article>
  );
}
