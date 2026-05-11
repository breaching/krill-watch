import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";

// Privacy policy. Lives outside the i18n dict because the copy is long
// and editorial - easier to read and review here than buried in a fat
// JSON-shaped object.
//
// Rendered at request time so the root layout's `headers().get("x-pathname")`
// resolves to the real /en or /fr URL - `force-static` would prerender
// without a request and bake `<html lang="fr">` into the EN build (broke
// SR/SEO on /en/privacy).
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isFr = locale === "fr";
  return {
    title: isFr ? "Confidentialité" : "Privacy policy",
    description: isFr
      ? "Comment krill-watch traite vos données - formulaire de contribution, journal serveur, et hébergement."
      : "How krill-watch handles your data - contribution form, server logs, hosting.",
    alternates: {
      canonical: `/${locale}/privacy`,
      languages: {
        fr: "/fr/privacy",
        en: "/en/privacy",
        "x-default": "/fr/privacy",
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
    title: "Politique de confidentialité",
    lead:
      "krill-watch est un outil OSINT bénévole et indépendant. Cette page documente toutes les données que le site collecte ou peut collecter, pourquoi, et comment elles sont stockées. Si quelque chose n'est pas clair, ouvrez une issue GitHub.",
    updated: "Dernière mise à jour : 30 avril 2026",
    sections: [
      {
        h: "Données collectées via le formulaire de contribution",
        body: [
          "Le formulaire /contribuer collecte uniquement ce que vous y saisissez volontairement :",
        ],
        list: [
          "Une catégorie (signalement de navire, transbordement, anomalie AIS, etc.)",
          "Une description en texte libre.",
          "Optionnellement : nom du contributeur, email, nom de navire, IMO, MMSI, date d'observation, latitude/longitude, et une photo (max 5 Mo, formats JPEG/PNG/WebP).",
        ],
        after:
          "Aucun champ n'est obligatoire en dehors de la catégorie et de la description. Le site ne pose pas de tracker tiers, ne lit pas votre carnet d'adresses, et ne demande jamais d'identifiants de comptes.",
      },
      {
        h: "Pourquoi ces données",
        body: [
          "Les contributions sont triées manuellement par les mainteneurs du projet pour évaluer la fiabilité et le risque d'un signalement avant publication. Une copie de chaque soumission est routée vers un canal Discord administrateur - ce canal n'inclut JAMAIS l'email ni le nom du contributeur, uniquement la catégorie et un extrait de la description (au plus 200 caractères) plus la photo si présente.",
          "L'email, s'il est fourni, sert UNIQUEMENT à vous recontacter pour clarifier un signalement. Il n'est jamais utilisé pour de la newsletter, du marketing, ni cédé à un tiers.",
        ],
      },
      {
        h: "Stockage et durée de conservation",
        body: [
          "Les contributions sont écrites dans une base DuckDB hébergée sur fly.io (région Paris CDG). Les photos sont stockées sur le même volume disque, sous data/contributions/, avec un nom de fichier slugifié.",
          "Politique de rétention : indéfinie pour le moment, avec un rappel d'audit mensuel. Le projet étant un outil d'enquête, certains signalements peuvent être pertinents des années après la soumission. Si vous souhaitez la suppression de vos données, contactez-nous (voir « Vos droits »).",
        ],
      },
      {
        h: "Journaux serveur",
        body: [
          "Les requêtes vers l'API et le frontend sont journalisées par les outils standard (uvicorn pour FastAPI, fly.io edge logs pour Next.js). Ces journaux contiennent : URL appelée, statut HTTP, horodatage, adresse IP du client, user-agent.",
          "Rétention 30 jours, après quoi les rotations système écrasent les anciennes entrées. Sentry (à venir) recevra les exceptions techniques sans payload utilisateur.",
        ],
      },
      {
        h: "Cookies et stockage navigateur",
        body: [
          "krill-watch ne pose AUCUN cookie de tracking. Le site utilise localStorage pour deux préférences UI : le mode satellite/carte (clé `krillMapStyle`) et l'état des couches de la /live (sérialisé dans l'URL, pas dans un cookie). Ces clés sont locales à votre navigateur et ne sont jamais transmises au serveur.",
          "Les ressources tierces chargées (tuiles OpenStreetMap/CARTO, imagerie ESRI/NASA GIBS, drapeaux flagcdn.com) peuvent poser leurs propres cookies - ce sont leurs politiques que vous devez consulter, pas la nôtre.",
        ],
      },
      {
        h: "Analytics",
        body: [
          "Le site PEUT charger un script d'analytics (Plausible ou Umami, configurés au moment du build). Ces deux fournisseurs ne posent pas de cookie, n'utilisent pas de fingerprinting persistant et n'envoient jamais d'identifiants individuels - seulement des compteurs agrégés (vues par page, pays, source de trafic).",
          "Quand le script n'est pas configuré, aucune requête d'analytics ne part. Vous pouvez vérifier la configuration en cours dans le code source : web/components/Analytics.tsx.",
        ],
      },
      {
        h: "Vos droits (RGPD)",
        body: [
          "Vous pouvez à tout moment demander :",
        ],
        list: [
          "L'accès aux données vous concernant détenues par le projet.",
          "La rectification d'une contribution.",
          "L'effacement de vos données.",
          "Une copie portable de vos contributions.",
        ],
        after:
          "Pour exercer ces droits, contactez le mainteneur via une issue GitHub (le moyen le plus rapide) ou par email à l'adresse listée dans les mentions légales.",
      },
      {
        h: "Sous-traitants et hébergement",
        body: [
          "fly.io (Paris) - hébergement applicatif et base DuckDB.",
          "AISStream.io - flux AIS public, n'a pas connaissance des utilisateurs du dashboard.",
          "Global Fishing Watch - données de pêche, n'a pas connaissance des utilisateurs du dashboard.",
          "NASA EOSDIS - imagerie GIBS et détections FIRMS, n'a pas connaissance des utilisateurs du dashboard.",
          "Wikidata / Wikipedia - données de référence, n'a pas connaissance des utilisateurs du dashboard.",
          "Discord - webhook de notification interne pour la modération des contributions (pas de PII transmis).",
        ],
        after:
          "Aucun de ces sous-traitants ne reçoit votre identité personnelle.",
      },
    ],
    backHome: "← Retour à l'accueil",
  },
  en: {
    title: "Privacy policy",
    lead:
      "krill-watch is a volunteer-run, independent OSINT tool. This page documents every piece of data the site collects or can collect, why, and how it is stored. If anything is unclear, please open a GitHub issue.",
    updated: "Last updated: 30 April 2026",
    sections: [
      {
        h: "Data collected via the contribution form",
        body: [
          "The /contribute form only collects what you voluntarily type in:",
        ],
        list: [
          "A category (vessel sighting, transhipment, AIS anomaly, etc.)",
          "A free-text description.",
          "Optional: contributor name, email, vessel name, IMO, MMSI, observation date, latitude/longitude, and a photo (max 5 MB, JPEG/PNG/WebP).",
        ],
        after:
          "No field is required besides category and description. The site sets no third-party trackers, does not read your address book, and never requests any login credentials.",
      },
      {
        h: "Why we collect this",
        body: [
          "Contributions are triaged manually by the maintainers to assess reliability and risk before publication. A copy of each submission is routed to an admin Discord channel - that channel NEVER contains the contributor's email or name, only the category and an excerpt of the description (200 chars max), plus the photo if present.",
          "Email, if provided, is used SOLELY to contact you back for clarification. It is never used for newsletters, marketing, or shared with third parties.",
        ],
      },
      {
        h: "Storage and retention",
        body: [
          "Contributions are written to a DuckDB database hosted on fly.io (Paris CDG region). Photos are stored on the same persistent volume under data/contributions/, with slugified filenames.",
          "Retention policy: currently indefinite, with a monthly audit reminder. The project is an investigative tool - some reports may stay relevant years after submission. If you want your data deleted, contact us (see Your rights).",
        ],
      },
      {
        h: "Server logs",
        body: [
          "Requests to the API and frontend are logged by standard tooling (uvicorn for FastAPI, fly.io edge logs for Next.js). Logs contain: called URL, HTTP status, timestamp, client IP address, user agent.",
          "Retention 30 days, after which system rotations overwrite older entries. Sentry (coming soon) receives technical exceptions without user payload.",
        ],
      },
      {
        h: "Cookies and browser storage",
        body: [
          "krill-watch sets NO tracking cookies. The site uses localStorage for two UI preferences: satellite/map mode (key `krillMapStyle`) and /live layer state (serialised into the URL, not a cookie). These keys are local to your browser and never transmitted to the server.",
          "Third-party resources loaded (OpenStreetMap/CARTO tiles, ESRI/NASA GIBS imagery, flagcdn.com flags) may set their own cookies - their policies apply, not ours.",
        ],
      },
      {
        h: "Analytics",
        body: [
          "The site MAY load an analytics script (Plausible or Umami, configured at build time). Both providers set no cookie, use no persistent fingerprinting, and never transmit individual identifiers - only aggregate counters (page views, country, referrer).",
          "When the script is not configured, no analytics request is sent. You can verify the current configuration in the source code: web/components/Analytics.tsx.",
        ],
      },
      {
        h: "Your rights (GDPR)",
        body: [
          "At any time, you can request:",
        ],
        list: [
          "Access to data the project holds about you.",
          "Rectification of a contribution.",
          "Erasure of your data.",
          "A portable copy of your contributions.",
        ],
        after:
          "To exercise these rights, contact the maintainer via a GitHub issue (fastest channel) or by email at the address listed in the legal notice.",
      },
      {
        h: "Sub-processors and hosting",
        body: [
          "fly.io (Paris) - application hosting and DuckDB database.",
          "AISStream.io - public AIS feed, has no knowledge of dashboard users.",
          "Global Fishing Watch - fishing data, has no knowledge of dashboard users.",
          "NASA EOSDIS - GIBS imagery and FIRMS detections, has no knowledge of dashboard users.",
          "Wikidata / Wikipedia - reference data, has no knowledge of dashboard users.",
          "Discord - internal notification webhook for contribution moderation (no PII transmitted).",
        ],
        after:
          "None of these sub-processors receives your personal identity.",
      },
    ],
    backHome: "← Back to home",
  },
} as const;

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = COPY[typed];

  return (
    <article className="px-5 py-16 max-w-3xl mx-auto prose prose-invert prose-headings:font-bold">
      <Link
        href={`/${typed}`}
        className="text-sm font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-accent)] no-underline"
      >
        {t.backHome}
      </Link>
      <h1 className="mt-6 text-3xl md:text-5xl font-bold tracking-tight">
        {t.title}
      </h1>
      <p className="text-[color:var(--color-text-muted)] text-sm font-mono">
        {t.updated}
      </p>
      <p className="mt-6 text-base leading-relaxed">{t.lead}</p>

      {t.sections.map((s) => (
        <section key={s.h} className="mt-8">
          <h2 className="text-xl mt-8">{s.h}</h2>
          {s.body.map((p, i) => (
            <p key={i} className="mt-3 leading-relaxed">
              {p}
            </p>
          ))}
          {("list" in s && s.list) ? (
            <ul className="mt-3 space-y-1.5">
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
