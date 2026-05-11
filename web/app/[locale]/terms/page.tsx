import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";

// Render at request time so the root layout reads x-pathname from the
// real URL and emits the correct <html lang>. `force-static` baked
// `lang="fr"` into the EN build.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isFr = locale === "fr";
  return {
    title: isFr ? "Conditions d'utilisation" : "Terms of use",
    description: isFr
      ? "Conditions d'utilisation du site krill-watch - usage, responsabilité, contributions, propriété intellectuelle."
      : "Terms of use for krill-watch - usage, liability, contributions, intellectual property.",
    alternates: {
      canonical: `/${locale}/terms`,
      languages: {
        fr: "/fr/terms",
        en: "/en/terms",
        "x-default": "/fr/terms",
      },
    },
    openGraph: {
      images: [{ url: "/api/og/default", width: 1200, height: 630, alt: "krill-watch" }],
    },
    twitter: { card: "summary_large_image", images: ["/api/og/default"] },
  };
}

const COPY = {
  fr: {
    title: "Conditions d'utilisation",
    lead:
      "krill-watch est mis à disposition tel quel, sans garantie. L'utilisation du site implique l'acceptation des conditions ci-dessous.",
    updated: "Dernière mise à jour : 30 avril 2026",
    sections: [
      {
        h: "Nature de l'outil",
        body: [
          "krill-watch est un projet bénévole, indépendant et open-source distribué sous licence GPL-3.0. Le site agrège des données publiques (AIS public via AISStream.io, Global Fishing Watch, registres officiels CCAMLR / IWC, Wikidata) et publie des indicateurs dérivés (sévérité, score de transbordement, alertes de zone).",
          "Le projet n'est PAS affilié à la Captain Paul Watson Foundation. Il est construit en soutien à leur travail de campagne mais ne représente ni leur position officielle ni leur méthodologie. Les fonds collectés par le bouton « Soutenir CPWF » vont directement à la fondation.",
        ],
      },
      {
        h: "Pas de valeur de preuve juridique",
        body: [
          "Les alertes, scores et incidents publiés sur krill-watch sont des leads d'enquête, PAS des verdicts. Aucune information produite par l'outil n'est utilisable telle quelle dans une procédure judiciaire ou administrative.",
          "L'AIS peut être éteint volontairement, soumis à des angles morts satellitaires, ou usurpé. Les coupures de signal et les croisements géographiques avec des zones protégées ne suffisent pas à établir une infraction. Toute action publique sur la base de ces données nécessite une vérification indépendante (photographies, manifestes, témoignages, imagerie satellite avec chaîne de garde).",
        ],
      },
      {
        h: "Responsabilité",
        body: [
          "Le site est fourni « EN L'ÉTAT », sans garantie de disponibilité, d'exactitude ou de pertinence à un usage donné. Les mainteneurs ne sont pas responsables des décisions prises sur la base des données publiées, ni des éventuelles indisponibilités du service.",
          "L'outil détecte des navires identifiés par leur MMSI. Une coïncidence MMSI ou une attribution erronée peut entraîner des conclusions incorrectes. Si vous repérez une erreur, ouvrez une issue GitHub.",
        ],
      },
      {
        h: "Contributions du public",
        body: [
          "En soumettant une contribution via /contribuer, vous garantissez :",
        ],
        list: [
          "Que les informations transmises sont véridiques au mieux de votre connaissance.",
          "Que vous détenez les droits sur les éventuelles photos partagées (ou qu'elles relèvent d'un usage légitime).",
          "Que vous n'incluez pas de données personnelles de tiers identifiables sans leur consentement.",
        ],
        after:
          "Les contributions peuvent être triées, archivées, et utilisées dans des publications éditoriales du projet (article hebdomadaire, dossier navire) avec attribution si vous l'avez demandée. Les contributions ne sont jamais revendues.",
      },
      {
        h: "Propriété intellectuelle",
        body: [
          "Le code source du projet est sous licence GPL-3.0 - voir LICENSE dans le dépôt GitHub.",
          "Les contenus éditoriaux du site (articles, fiches, captures écran annotées) sont sous Creative Commons BY-SA 4.0 sauf mention contraire - vous pouvez les réutiliser à condition de citer krill-watch et de partager sous la même licence.",
          "Les noms de marques mentionnés (Aker BioMarine, Pingtan, Hvalur, etc.) appartiennent à leurs propriétaires respectifs et ne sont cités qu'à des fins de documentation factuelle.",
        ],
      },
      {
        h: "Modifications",
        body: [
          "Ces conditions peuvent évoluer. Toute modification substantielle est annoncée via le journal des changements GitHub. La version en vigueur est celle datée en haut de cette page.",
        ],
      },
      {
        h: "Droit applicable",
        body: [
          "Le projet est hébergé en France (fly.io, région Paris CDG). Le droit français s'applique aux litiges relatifs à l'utilisation du site.",
        ],
      },
    ],
    backHome: "← Retour à l'accueil",
  },
  en: {
    title: "Terms of use",
    lead:
      "krill-watch is provided as-is, without warranty. Using the site implies acceptance of the terms below.",
    updated: "Last updated: 30 April 2026",
    sections: [
      {
        h: "Nature of the tool",
        body: [
          "krill-watch is a volunteer, independent open-source project distributed under the GPL-3.0 license. The site aggregates public data (public AIS via AISStream.io, Global Fishing Watch, official registries CCAMLR / IWC, Wikidata) and publishes derived indicators (severity, transhipment score, zone alerts).",
          "The project is NOT affiliated with the Captain Paul Watson Foundation. It is built in support of their campaign work but represents neither their official position nor their methodology. Funds collected via the « Support CPWF » button go directly to the foundation.",
        ],
      },
      {
        h: "Not legal evidence",
        body: [
          "Alerts, scores and incidents published on krill-watch are investigative leads, NOT verdicts. No information produced by the tool is admissible as-is in a judicial or administrative procedure.",
          "AIS can be switched off voluntarily, suffer satellite blind spots, or be spoofed. Signal gaps and geographic intersections with protected zones are not enough to establish an offence. Any public action based on this data requires independent verification (photographs, manifests, witness statements, satellite imagery with chain of custody).",
        ],
      },
      {
        h: "Liability",
        body: [
          "The site is provided « AS IS », without guarantee of availability, accuracy, or fitness for any given use. Maintainers are not liable for decisions made on the basis of the published data, nor for service unavailability.",
          "The tool detects vessels identified by their MMSI. A MMSI collision or incorrect attribution may lead to incorrect conclusions. If you spot an error, please open a GitHub issue.",
        ],
      },
      {
        h: "Public contributions",
        body: [
          "By submitting via /contribute, you warrant that:",
        ],
        list: [
          "The information you submit is true to the best of your knowledge.",
          "You hold the rights to any photos shared (or that they fall under fair use).",
          "You do not include identifiable personal data of third parties without their consent.",
        ],
        after:
          "Contributions may be triaged, archived, and used in editorial outputs of the project (weekly review, vessel dossier) with attribution if you requested it. Contributions are never resold.",
      },
      {
        h: "Intellectual property",
        body: [
          "The source code of the project is licensed under GPL-3.0 - see LICENSE in the GitHub repository.",
          "Editorial content (articles, fact sheets, annotated screenshots) is published under Creative Commons BY-SA 4.0 unless otherwise noted - you may reuse it provided you cite krill-watch and share under the same license.",
          "Brand names mentioned (Aker BioMarine, Pingtan, Hvalur, etc.) belong to their respective owners and are cited only for the purpose of factual documentation.",
        ],
      },
      {
        h: "Changes",
        body: [
          "These terms may evolve. Any substantial change is announced via the GitHub changelog. The version in force is the one dated at the top of this page.",
        ],
      },
      {
        h: "Governing law",
        body: [
          "The project is hosted in France (fly.io, Paris CDG region). French law applies to disputes related to the use of the site.",
        ],
      },
    ],
    backHome: "← Back to home",
  },
} as const;

export default async function TermsPage({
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
      <p className="text-[color:var(--color-text-muted)] text-sm font-mono mt-2">
        {t.updated}
      </p>
      <p className="mt-6 text-base leading-relaxed">{t.lead}</p>

      {t.sections.map((s) => (
        <section key={s.h} className="mt-8">
          <h2 className="text-xl font-bold mt-8 mb-3">{s.h}</h2>
          {s.body.map((p, i) => (
            <p key={i} className="mt-3 leading-relaxed">
              {p}
            </p>
          ))}
          {("list" in s && s.list) ? (
            <ul className="list-disc pl-6 mt-3 space-y-1.5">
              {s.list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
          {"after" in s && s.after ? (
            <p className="mt-3 leading-relaxed">{s.after}</p>
          ) : null}
        </section>
      ))}
    </article>
  );
}
