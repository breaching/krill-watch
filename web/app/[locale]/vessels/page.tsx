import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { VESSELS, type VesselMission } from "@/data/vessels";
import { isLocale, getDict, localized, type Locale } from "@/lib/i18n";
import { slugify } from "@/lib/utils";
import { Flag } from "@/components/Flag";
import { LiveStatusBanner } from "@/components/LiveStatusBanner";
import { MissionBadge } from "@/components/MissionBadge";
import { Acronym } from "@/components/Acronym";
import { fetchVesselSummaries, apiBaseUrl, type VesselSummary } from "@/lib/krill-watch";
import { VesselsMapClient } from "@/components/map/VesselsMapClient";
import type { LiveFleetVessel } from "@/components/map/LiveTrackerMap";

const MISSION_ORDER: VesselMission[] = [
  "krill",
  "whaling",
  "galapagos",
  "west_africa",
  "iuu_fishing",
];

function missionLabel(
  m: VesselMission,
  t: ReturnType<typeof getDict>["vessels"],
): string {
  if (m === "krill") return t.missionKrill;
  if (m === "whaling") return t.missionWhaling;
  if (m === "galapagos") return t.missionGalapagos;
  if (m === "west_africa") return t.missionWestAfrica;
  return t.missionIuuFishing;
}

function missionTone(m: VesselMission): string {
  if (m === "whaling") return "var(--color-danger)";
  if (m === "galapagos") return "var(--color-warn)";
  if (m === "west_africa") return "var(--color-info)";
  if (m === "iuu_fishing") return "var(--color-warn)";
  return "var(--color-accent)";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDict(locale).vessels;
  return {
    title: `${t.title} · krill-watch`,
    description: t.lead,
    alternates: {
      canonical: `/${locale}/vessels`,
      languages: { fr: "/fr/vessels", en: "/en/vessels" },
    },
    openGraph: {
      title: `${t.title} · krill-watch`,
      description: t.lead,
      images: [{ url: "/api/og/default", width: 1200, height: 630, alt: "krill-watch" }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${t.title} · krill-watch`,
      description: t.lead,
      images: ["/api/og/default"],
    },
  };
}

export default async function VesselsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed).vessels;

  const summaries = await fetchVesselSummaries();
  // Include vessels with EITHER a live AIS position OR a fallback home_port
  // - the map distinguishes them visually via ``position_source``.
  const fleet: LiveFleetVessel[] = summaries
    .filter((v: VesselSummary) => v.last_position && v.last_position.lat != null)
    .map((v: VesselSummary) => ({
      // mmsi is required by the type but irrelevant for home-port markers;
      // fall back to slug so the dedupe key stays unique.
      mmsi: v.mmsi ?? v.slug,
      slug: v.slug,
      name: v.name,
      flag: v.flag,
      severity: v.severity,
      friendly: v.friendly,
      current_zones: v.current_zones,
      last_position: {
        lat: v.last_position!.lat,
        lon: v.last_position!.lon,
        ts: v.last_position!.ts,
        sog: null,
        cog: null,
        port_name: v.last_position!.port_name ?? null,
        port_country: v.last_position!.port_country ?? null,
        port_note: v.last_position!.port_note ?? null,
      },
      last_seen: v.last_seen,
      position_source: v.position_source ?? null,
    }));
  const base = apiBaseUrl();

  return (
    <section className="px-5 py-16 max-w-5xl mx-auto">
      <h1 className="text-3xl md:text-5xl font-bold">{t.title}</h1>
      <p className="text-[color:var(--color-text-muted)] mt-3 max-w-3xl">{t.lead}</p>

      <LiveStatusBanner locale={typed} />

      {/* Fleet map with ambient traffic toggle */}
      <Suspense fallback={<div className="mt-6 h-[480px] rounded-xl bg-[color:var(--color-surface)] border border-[color:var(--color-border)] animate-pulse" />}>
        <VesselsMapClient
          fleet={fleet}
          apiBase={base}
          locale={typed}
        />
      </Suspense>

      <div className="card p-6 mt-10 bg-gradient-to-br from-[color:var(--color-info)]/10 to-transparent border-[color:var(--color-info)]/30">
        <p className="text-xs uppercase tracking-wider text-[color:var(--color-info)] mb-2">
          {t.embedTitle}
        </p>
        <p className="text-base text-[color:var(--color-text-muted)] max-w-3xl">{t.embedBody}</p>
        <a
          href={`/${typed}/live`}
          className="btn btn-primary mt-5"
        >
          {t.embedCta}
        </a>
      </div>

      {MISSION_ORDER.map((mission) => {
        const vessels = VESSELS.filter((v) => v.mission === mission);
        if (vessels.length === 0) return null;
        return (
          <div key={mission} id={mission} className="mt-12 scroll-mt-24">
            <div className="flex items-baseline gap-3 mb-4">
              <h2
                className="text-xs uppercase tracking-wider font-mono"
                style={{ color: missionTone(mission) }}
              >
                {missionLabel(mission, t)}
              </h2>
              <span className="text-xs text-[color:var(--color-text-muted)]">
                {vessels.length}
              </span>
            </div>
            <ul className="grid gap-3">
              {vessels.map((v) => {
                const slug = slugify(v.name);
                const isCpwf = v.flag === "CPWF";
                return (
                  <li key={v.name}>
                    <Link
                      href={`/${typed}/vessels/${slug}`}
                      className={`card p-4 flex flex-wrap items-start gap-4 justify-between hover:translate-y-[-2px] hover:border-[color:var(--color-accent)]/50 transition-all block ${
                        isCpwf ? "border-[color:var(--color-cpwf)]/40" : ""
                      }`}
                      style={
                        mission === "whaling"
                          ? { borderColor: "color-mix(in srgb, var(--color-danger) 35%, var(--color-border))" }
                          : undefined
                      }
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Flag code={isCpwf ? "CPWF" : v.flag} size="lg" />
                          <p className="font-bold">{v.name}</p>
                          <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
                            {v.flag}
                          </span>
                          {v.imo && (
                            <span className="text-xs font-mono text-[color:var(--color-text-muted)]">
                              <Acronym term="IMO" locale={typed}>IMO</Acronym> {v.imo}
                            </span>
                          )}
                          {isCpwf && (
                            <span className="tag tag-good text-xs">CPWF</span>
                          )}
                          {mission === "whaling" && (
                            <MissionBadge mission="whaling" locale={typed} />
                          )}
                        </div>
                        <p className="text-sm text-[color:var(--color-text-muted)] mt-1">{v.operator}</p>
                        <p className="text-sm mt-2 max-w-2xl">{localized(v.notes, typed)}</p>
                      </div>
                      <span className="text-[color:var(--color-text-muted)] text-lg flex-shrink-0" aria-hidden>→</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
