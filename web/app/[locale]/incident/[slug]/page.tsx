import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/lib/i18n";
import { Flag } from "@/components/Flag";
import { SeverityBadge } from "@/components/SeverityBadge";
import { apiBaseUrl } from "@/lib/krill-watch";
import {
  buildIncidentHeadline,
  fetchIncident,
  fetchIncidentsList,
  formatDetectedAt,
  type Incident,
} from "@/lib/incidents";
import { IncidentMap } from "./IncidentMap";
import { IncidentSources } from "./IncidentSources";
import { IncidentContext } from "./IncidentContext";
import { ShareButton } from "@/components/share/ShareButton";
import { SupportCTA } from "@/components/SupportCTA";
import { buildShareTitle } from "@/lib/share-urls";

// 5-minute soft revalidate. Hard revalidations are pushed by the
// FastAPI emitter via /api/revalidate (see web/app/api/revalidate),
// so this is the worst-case ceiling, not the typical refresh cadence.
export const revalidate = 300;
// We accept slugs that aren't in the pre-rendered set — they'll be
// generated on demand, then cached.
export const dynamicParams = true;

const STRINGS = {
  fr: {
    backLink: "← Retour au tracker live",
    notFoundTitle: "Incident introuvable",
    detectedAtLabel: "Détecté le",
    scoreLabel: "Score",
    viewVessel: "Voir le navire",
    viewLive: "Voir sur le tracker live",
    eventLabels: {
      ZONE_ENTERED: "Entrée en zone protégée",
      AIS_GAP_OPENED: "Coupure AIS",
      TRANSHIPMENT_DETECTED: "Transbordement suspecté",
      SEVERITY_CHANGED: "Réévaluation de sévérité",
    } as const,
  },
  en: {
    backLink: "← Back to the live tracker",
    notFoundTitle: "Incident not found",
    detectedAtLabel: "Detected at",
    scoreLabel: "Score",
    viewVessel: "View vessel",
    viewLive: "View on live tracker",
    eventLabels: {
      ZONE_ENTERED: "Protected zone entry",
      AIS_GAP_OPENED: "AIS gap",
      TRANSHIPMENT_DETECTED: "Suspected transhipment",
      SEVERITY_CHANGED: "Severity raised",
    } as const,
  },
} as const;

type RouteParams = { locale: string; slug: string };

export async function generateStaticParams() {
  // Pre-render the most-recent 50 incidents at build time. The list is
  // best-effort — if the OSINT box is offline we still ship an empty
  // params set and rely on `dynamicParams` to render fresh slugs JIT.
  const incidents = await fetchIncidentsList(50);
  return incidents.flatMap((i) =>
    (["fr", "en"] as const).map((locale) => ({ locale, slug: i.slug })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<RouteParams>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return { title: "Not found" };
  const incident = await fetchIncident(slug);
  if (!incident) return { title: STRINGS[locale].notFoundTitle };

  const headline = buildIncidentHeadline(incident, locale);
  const detected = formatDetectedAt(incident.detectedAt, locale);
  const description =
    locale === "fr"
      ? `${incident.severity} — détecté ${detected}.`
      : `${incident.severity} — detected ${detected}.`;
  const ogPath = `/api/og/incident/${encodeURIComponent(incident.slug)}`;

  return {
    title: `${headline} · krill-watch`,
    description,
    openGraph: {
      title: headline,
      description,
      images: [{ url: ogPath, width: 1200, height: 630, alt: headline }],
      type: "article",
      locale: locale === "fr" ? "fr_FR" : "en_US",
      siteName: "krill-watch",
    },
    twitter: {
      card: "summary_large_image",
      title: headline,
      description,
      images: [ogPath],
    },
    alternates: {
      canonical: `/${locale}/incident/${incident.slug}`,
      languages: {
        fr: `/fr/incident/${incident.slug}`,
        en: `/en/incident/${incident.slug}`,
      },
    },
  };
}

export default async function IncidentPage({
  params,
}: {
  params: Promise<RouteParams>;
}) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = STRINGS[typed];

  const incident = await fetchIncident(slug);
  if (!incident) notFound();

  return <IncidentArticle incident={incident} locale={typed} t={t} />;
}

type ArticleProps = {
  incident: Incident;
  locale: Locale;
  t: (typeof STRINGS)[Locale];
};

function IncidentArticle({ incident, locale, t }: ArticleProps) {
  const headline = buildIncidentHeadline(incident, locale);
  const detected = formatDetectedAt(incident.detectedAt, locale);
  const eventLabel = t.eventLabels[incident.eventType];
  const apiBase = apiBaseUrl();
  const siteOrigin =
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://krill-watch.org";
  const canonicalUrl = `${siteOrigin.replace(/\/+$/, "")}/${locale}/incident/${incident.slug}`;
  const shareContext = {
    kind: "incident" as const,
    slug: incident.slug,
    url: canonicalUrl,
    title: buildShareTitle({ kind: "incident", headline }, locale),
  };

  return (
    <article className="px-5 py-12 max-w-4xl mx-auto">
      <Link
        href={`/${locale}/live`}
        className="text-sm font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-accent)]"
      >
        {t.backLink}
      </Link>

      <header className="mt-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
          <SeverityBadge severity={incident.severity} locale={locale} size="md" />
          <span>{eventLabel}</span>
          <span aria-hidden>·</span>
          <span>
            {t.detectedAtLabel} <time dateTime={incident.detectedAt}>{detected}</time>
          </span>
        </div>

        <h1 className="text-3xl md:text-5xl font-bold tracking-tight leading-tight">
          {headline}
        </h1>

        <div className="flex flex-wrap items-center gap-3 text-sm text-[color:var(--color-text-muted)]">
          {incident.vessel.flag && <Flag code={incident.vessel.flag} size="sm" />}
          <span>
            {incident.vessel.flag ?? "—"}
            {" · "}
            {incident.vessel.name}
          </span>
          {typeof incident.score === "number" && (
            <span className="font-mono">
              · {t.scoreLabel} {incident.score.toFixed(2)}
            </span>
          )}
          {incident.position && (
            <span className="font-mono">
              · {incident.position.lat.toFixed(2)}°,{" "}
              {incident.position.lon.toFixed(2)}°
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <ShareButton context={shareContext} locale={locale} variant="primary" />
          <Link
            href={`/${locale}/vessels/${incident.vessel.slug}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[color:var(--color-border)] text-sm font-mono uppercase tracking-wider hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]"
          >
            {t.viewVessel} →
          </Link>
          <Link
            href={`/${locale}/live`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[color:var(--color-border)] text-sm font-mono uppercase tracking-wider hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]"
          >
            {t.viewLive} →
          </Link>
        </div>
      </header>

      <div className="mt-10">
        {apiBase ? (
          <IncidentMap
            vesselSlug={incident.vessel.slug}
            apiBase={apiBase}
            position={incident.position}
            detectedAt={incident.detectedAt}
            severity={incident.severity}
            locale={locale}
          />
        ) : (
          <div className="h-[200px] rounded-2xl border border-[color:var(--color-border)] flex items-center justify-center text-sm text-[color:var(--color-text-muted)]">
            {locale === "fr"
              ? "Carte indisponible — service OSINT injoignable."
              : "Map unavailable — OSINT service unreachable."}
          </div>
        )}
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <IncidentContext campaignSlug={incident.campaignSlug} locale={locale} />
        <IncidentSources sources={incident.sources} locale={locale} />
      </div>

      <div className="mt-12">
        <SupportCTA variant="banner" locale={locale} />
      </div>
    </article>
  );
}
