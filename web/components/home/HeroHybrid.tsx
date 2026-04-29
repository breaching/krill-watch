import Link from "next/link";
import {
  fetchLiveStats,
  fetchLivePositions,
  fetchVesselSummaries,
} from "@/lib/krill-watch";
import {
  buildHeadline,
  type HeadlineInput,
  type HeadlineSeverity,
} from "@/lib/headline-builder";
import { type Locale } from "@/lib/i18n";
import { HeroHeadline } from "./HeroHeadline";
import { HeroMiniMap } from "./HeroMiniMap";
import { HeroStats } from "./HeroStats";
import frHero from "@/i18n/locales/fr.json";
import enHero from "@/i18n/locales/en.json";

const HERO_DICT = { fr: frHero, en: enHero } as const;

const NON_NORMAL: HeadlineSeverity[] = ["CRITICAL", "SUSPICIOUS", "WATCH"];

const ZONE_PRIORITY = ["48.1", "48.2", "48.3", "48.4", "48.5", "48.6"];

function pickHottestZone(
  vessels: { current_zones: string[]; severity: string }[],
): { code: string; vesselCount: number } | null {
  const counts = new Map<string, number>();
  for (const v of vessels) {
    if (!NON_NORMAL.includes(v.severity as HeadlineSeverity)) continue;
    for (const raw of v.current_zones) {
      const code = normalizeZone(raw);
      if (!code) continue;
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  let best: { code: string; vesselCount: number } | null = null;
  for (const [code, vesselCount] of counts) {
    if (!best || vesselCount > best.vesselCount) {
      best = { code, vesselCount };
    } else if (
      best.vesselCount === vesselCount &&
      ZONE_PRIORITY.indexOf(code) >= 0 &&
      ZONE_PRIORITY.indexOf(code) < ZONE_PRIORITY.indexOf(best.code)
    ) {
      best = { code, vesselCount };
    }
  }
  return best;
}

function normalizeZone(raw: string): string | null {
  // Accepts "CCAMLR-48.1", "48.1", "Subarea 48.1" etc. — extracts "48.1"
  const m = raw.match(/(\d{2}\.\d)/);
  return m?.[1] ?? null;
}

function buildInputFrom(
  stats: Awaited<ReturnType<typeof fetchLiveStats>>,
  vessels: Awaited<ReturnType<typeof fetchVesselSummaries>>,
): HeadlineInput {
  if (!stats) {
    return {
      vesselsBySeverity: {},
      hottestZone: null,
      totalCritical: 0,
      totalSuspicious: 0,
      totalTracked: 0,
    };
  }
  const by = stats.by_severity ?? {};
  return {
    vesselsBySeverity: by as Partial<Record<HeadlineSeverity, number>>,
    hottestZone: pickHottestZone(vessels),
    totalCritical: by["CRITICAL"] ?? 0,
    totalSuspicious: by["SUSPICIOUS"] ?? 0,
    totalTracked: stats.tracked ?? stats.fleet_size ?? 0,
  };
}

export async function HeroHybrid({ locale }: { locale: Locale }) {
  const [stats, vessels, positions] = await Promise.all([
    fetchLiveStats(),
    fetchVesselSummaries(),
    fetchLivePositions(),
  ]);
  const input = buildInputFrom(stats, vessels);
  const headline = buildHeadline(input, locale);
  const heroDict = HERO_DICT[locale];

  const severityByMmsi = new Map<string, string>();
  for (const v of vessels) {
    if (v.mmsi) severityByMmsi.set(v.mmsi, v.severity || "UNKNOWN");
  }
  const positionsForMap = positions
    .filter(
      (p): p is typeof p & { lat: number; lon: number } =>
        p.lat != null && p.lon != null,
    )
    .map((p) => ({
      lat: p.lat,
      lon: p.lon,
      severity: p.friendly
        ? "CPWF"
        : severityByMmsi.get(p.mmsi) ?? "UNKNOWN",
    }));

  const ctaPrimaryHref = `/${locale}/live`;
  const ctaPrimaryLabel =
    locale === "fr" ? "Voir la carte live" : "Open the live map";
  const ctaSecondaryHref = `/${locale}/about`;
  const ctaSecondaryLabel = heroDict.heroHybrid.ctaUnderstand;

  return (
    <section className="px-5 pt-20 pb-10 md:pt-24 md:pb-14 max-w-6xl mx-auto">
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-6 md:gap-10 items-start">
        <div>
          <HeroHeadline headline={headline} />

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href={ctaPrimaryHref} className="btn btn-primary">
              {ctaPrimaryLabel} →
            </Link>
            <Link href={ctaSecondaryHref} className="btn btn-ghost">
              {ctaSecondaryLabel} ↓
            </Link>
          </div>

          <HeroStats
            locale={locale}
            totalCritical={input.totalCritical}
            totalSuspicious={input.totalSuspicious}
            totalWatch={input.vesselsBySeverity.WATCH ?? 0}
          />
        </div>

        <HeroMiniMap locale={locale} positions={positionsForMap} />
      </div>
    </section>
  );
}

export default HeroHybrid;
