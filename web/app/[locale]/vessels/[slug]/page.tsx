import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getDict, type Locale } from "@/lib/i18n";
import { Flag } from "@/components/Flag";
import {
  fetchVesselDetail,
  fetchVesselOperatorBackground,
  fetchVesselSanctions,
  apiBaseUrl,
} from "@/lib/krill-watch";
import { EventLogWithFilters } from "@/components/vessels/EventLogWithFilters";
import { IncidentList } from "@/components/vessels/IncidentList";
import { OperatorBackgroundSection } from "@/components/vessels/OperatorBackgroundSection";
import { SanctionsSection } from "@/components/vessels/SanctionsSection";
import { VesselDetailClient } from "./VesselDetailClient";
import { ShareButton } from "@/components/share/ShareButton";
import { SupportCTA } from "@/components/SupportCTA";
import { buildShareTitle } from "@/lib/share-urls";
import { VESSELS } from "@/data/vessels";
import { slugify } from "@/lib/utils";

export function generateStaticParams() {
  return VESSELS.flatMap((v) => [
    { locale: "fr", slug: slugify(v.name) },
    { locale: "en", slug: slugify(v.name) },
  ]);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const live = await fetchVesselDetail(slug);
  const staticVessel = VESSELS.find((v) => slugify(v.name) === slug);
  const name = live?.summary.name ?? staticVessel?.name ?? slug;
  const flag = live?.summary.flag ?? staticVessel?.flag ?? null;
  const severity = live?.summary.severity ?? null;

  const title =
    locale === "fr"
      ? `${name}${flag ? ` (${flag})` : ""} - dossier krill-watch`
      : `${name}${flag ? ` (${flag})` : ""} - krill-watch dossier`;
  const description =
    locale === "fr"
      ? `Dossier OSINT du navire ${name}${severity ? ` - niveau ${severity}` : ""}. Trace AIS, événements, incidents documentés.`
      : `OSINT dossier on vessel ${name}${severity ? ` - ${severity} severity` : ""}. AIS track, events and documented incidents.`;
  const ogPath = `/api/og/vessel/${encodeURIComponent(slug)}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      locale: locale === "fr" ? "fr_FR" : "en_GB",
      images: [{ url: ogPath, width: 1200, height: 630, alt: name }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogPath],
    },
    alternates: {
      canonical: `/${locale}/vessels/${slug}`,
      languages: {
        fr: `/fr/vessels/${slug}`,
        en: `/en/vessels/${slug}`,
      },
    },
  };
}

const SEVERITY_TONE: Record<string, string> = {
  CRITICAL: "var(--color-danger)",
  ELEVATED: "var(--color-warn)",
  HIGH: "var(--color-warn)",
  MEDIUM: "var(--color-info)",
  LOW: "var(--color-good)",
  CPWF: "var(--color-good)",
  UNKNOWN: "var(--color-text-muted)",
};

export default async function VesselDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed);
  const tv = t.vesselDetail;

  // Try static data first
  const staticVessel = VESSELS.find((v) => slugify(v.name) === slug);

  // Three OSINT calls fired in parallel - each takes 100-300 ms upstream
  // and they're independent, so the cumulative wait drops from ~600 ms
  // to max(individual). The section components accept the pre-fetched
  // response via `prefetched` and skip their internal fetch.
  const [live, operatorBackground, sanctions] = await Promise.all([
    fetchVesselDetail(slug),
    fetchVesselOperatorBackground(slug),
    fetchVesselSanctions(slug),
  ]);

  if (!staticVessel && !live) notFound();

  const name = live?.summary.name ?? staticVessel?.name ?? slug;
  const flag = live?.summary.flag ?? staticVessel?.flag ?? null;
  const operator = live?.summary.operator ?? staticVessel?.operator ?? null;
  const imo = live?.summary.imo ?? staticVessel?.imo ?? null;
  const mmsi = live?.summary.mmsi ?? null;
  const severity = live?.summary.severity ?? "UNKNOWN";
  const currentZones = live?.summary.current_zones ?? [];
  const lastSeen = live?.summary.last_seen ?? null;
  const lastPos = live?.summary.last_position ?? null;
  const events = live?.events ?? [];
  const incidents = live?.incidents ?? [];
  const friendly = live?.summary.friendly ?? false;

  const severityColor = SEVERITY_TONE[severity] ?? SEVERITY_TONE.UNKNOWN;

  return (
    <article className="px-5 py-16 max-w-6xl mx-auto">
      <Link
        href={`/${typed}/vessels`}
        className="text-sm font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-accent)]"
      >
        {tv.backLink}
      </Link>

      <header className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            {flag && <Flag code={flag} size="lg" />}
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight">{name}</h1>
            {friendly && (
              <span className="tag tag-good text-xs">CPWF</span>
            )}
          </div>
          {operator && (
            <p className="text-[color:var(--color-text-muted)] mt-2 text-lg">{operator}</p>
          )}
          <div className="flex flex-wrap gap-4 mt-3 text-sm font-mono">
            {imo && <span className="text-[color:var(--color-text-muted)]">IMO {imo}</span>}
            {mmsi && <span className="text-[color:var(--color-text-muted)]">MMSI {mmsi}</span>}
            {flag && <span>{`${tv.flagLabel}: ${flag === "CPWF" ? "CPWF" : flag}`}</span>}
          </div>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div
            className="px-4 py-2 rounded-xl border font-mono text-sm font-bold"
            style={{
              color: severityColor,
              borderColor: severityColor,
              background: `color-mix(in srgb, ${severityColor} 10%, transparent)`,
            }}
          >
            {severity}
          </div>
          {currentZones.length > 0 && (
            <div className="flex flex-wrap gap-1 justify-end">
              {currentZones.map((z) => (
                <span key={z} className="text-xs font-mono px-2 py-0.5 rounded bg-[color:var(--color-surface-2)] text-[color:var(--color-text-muted)]">
                  {z}
                </span>
              ))}
            </div>
          )}
          <ShareButton
            locale={typed}
            context={{
              kind: "vessel",
              slug,
              url: `${(process.env.NEXT_PUBLIC_SITE_URL ?? "https://krill-free.org").replace(/\/+$/, "")}/${typed}/vessels/${slug}`,
              title: buildShareTitle(
                { kind: "vessel", vesselName: name, vesselFlag: flag },
                typed,
              ),
            }}
            variant="ghost"
          />
        </div>
      </header>

      <div className="mt-10">
        <VesselDetailClient
          slug={slug}
          apiBase={apiBaseUrl() ?? ""}
          locale={typed}
        />
      </div>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: vessel identity + position */}
        <div className="lg:col-span-1 space-y-6">
          {staticVessel?.notes && (
            <section className="card p-5">
              <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
                {locale === "fr" ? "Contexte" : "Context"}
              </h2>
              <p className="text-sm leading-relaxed">
                {locale === "fr" ? staticVessel.notes.fr : staticVessel.notes.en}
              </p>
            </section>
          )}

          {lastPos && (
            <section className="card p-5">
              <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
                {locale === "fr" ? "Dernière position" : "Last position"}
              </h2>
              <p className="font-mono text-sm">
                {lastPos.lat.toFixed(4)}°, {lastPos.lon.toFixed(4)}°
              </p>
              {lastSeen && (
                <p className="text-xs text-[color:var(--color-text-muted)] mt-1">
                  {new Date(lastSeen).toLocaleString("en-GB", {
                    timeZone: "UTC",
                    dateStyle: "medium",
                    timeStyle: "short",
                  })} UTC
                </p>
              )}
              {mmsi && (
                <a
                  href={`https://www.marinetraffic.com/en/ais/details/ships/mmsi:${mmsi}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block mt-3 text-xs text-[color:var(--color-info)] hover:underline"
                >
                  MarineTraffic ↗
                </a>
              )}
            </section>
          )}

          {live && (
            <p className="text-xs text-[color:var(--color-text-muted)] font-mono">
              {tv.liveData}
            </p>
          )}
        </div>

        {/* Right: event log with filter chips */}
        <div className="lg:col-span-2">
          <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-4">
            {tv.eventLogHeading}
            {events.length > 0 && (
              <span className="ml-2 text-[color:var(--color-text-muted)]">({events.length})</span>
            )}
          </h2>

          <EventLogWithFilters events={events} locale={typed} />
        </div>
      </div>

      {live && (
        <section className="mt-12">
          <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-4">
            {tv.incidentsHeading}
            {incidents.length > 0 && (
              <span className="ml-2 text-[color:var(--color-text-muted)]">
                ({incidents.length})
              </span>
            )}
          </h2>
          <IncidentList incidents={incidents} locale={typed} />
        </section>
      )}

      <OperatorBackgroundSection
        slug={slug}
        locale={typed}
        prefetched={operatorBackground}
      />

      <SanctionsSection
        slug={slug}
        locale={typed}
        prefetched={sanctions}
      />

      <div className="mt-12 flex justify-end">
        <SupportCTA variant="minimal" locale={typed} />
      </div>
    </article>
  );
}
