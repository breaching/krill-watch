import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { VESSELS, type VesselMission } from "@/data/vessels";
import { isLocale, getDict, localized, type Locale } from "@/lib/i18n";
import { flagEmoji } from "@/lib/utils";
import { LiveStatusBanner } from "@/components/LiveStatusBanner";
import { watchUrl, fetchLivePositions, apiBaseUrl } from "@/lib/krill-watch";
import { VesselsMapClient } from "@/components/map/VesselsMapClient";

function slugify(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
}

const MISSION_ORDER: VesselMission[] = ["krill", "whaling", "iuu_fishing"];

function missionLabel(
  m: VesselMission,
  t: ReturnType<typeof getDict>["vessels"],
): string {
  if (m === "krill") return t.missionKrill;
  if (m === "whaling") return t.missionWhaling;
  return t.missionIuuFishing;
}

function missionTone(m: VesselMission): string {
  if (m === "whaling") return "var(--color-danger)";
  if (m === "iuu_fishing") return "var(--color-warn)";
  return "var(--color-accent)";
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

  const [livePositions] = await Promise.all([fetchLivePositions()]);
  const base = apiBaseUrl();

  return (
    <section className="px-5 py-16 max-w-5xl mx-auto">
      <h1 className="text-3xl md:text-5xl font-bold">{t.title}</h1>
      <p className="text-[color:var(--color-text-muted)] mt-3 max-w-3xl">{t.lead}</p>

      <LiveStatusBanner locale={typed} />

      {/* Fleet map with ambient traffic toggle */}
      <Suspense fallback={<div className="mt-6 h-[480px] rounded-xl bg-[color:var(--color-surface)] border border-[color:var(--color-border)] animate-pulse" />}>
        <VesselsMapClient
          fleet={livePositions}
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
          href={watchUrl()}
          target="_blank"
          rel="noreferrer"
          className="btn btn-primary mt-5"
        >
          {t.embedCta}
        </a>
      </div>

      {MISSION_ORDER.map((mission) => {
        const vessels = VESSELS.filter((v) => v.mission === mission);
        if (vessels.length === 0) return null;
        return (
          <div key={mission} className="mt-12">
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
                          <span className="text-lg" aria-hidden>
                            {isCpwf ? "🦐" : flagEmoji(v.flag)}
                          </span>
                          <p className="font-bold">{v.name}</p>
                          <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
                            {v.flag}
                          </span>
                          {v.imo && (
                            <span className="text-xs font-mono text-[color:var(--color-text-muted)]">
                              IMO {v.imo}
                            </span>
                          )}
                          {isCpwf && (
                            <span className="tag tag-good text-xs">CPWF</span>
                          )}
                          {mission === "whaling" && (
                            <span
                              className="text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded-full"
                              style={{
                                background: "color-mix(in srgb, var(--color-danger) 15%, transparent)",
                                color: "var(--color-danger)",
                                border: "1px solid color-mix(in srgb, var(--color-danger) 40%, transparent)",
                              }}
                            >
                              {t.missionWhaling}
                            </span>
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
