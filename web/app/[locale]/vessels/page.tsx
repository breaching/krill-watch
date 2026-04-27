import Link from "next/link";
import { notFound } from "next/navigation";
import { VESSELS } from "@/data/vessels";
import { isLocale, getDict, localized, type Locale } from "@/lib/i18n";
import { flagEmoji } from "@/lib/utils";
import { LiveStatusBanner } from "@/components/LiveStatusBanner";
import { FleetMap } from "@/components/map/FleetMap";
import { fetchFleetSummary, type Severity } from "@/lib/krill-watch";

function slugify(name: string): string {
  return name.toLowerCase().replace(/ /g, "_");
}

const SEVERITY_DOT: Record<Severity, string> = {
  CRITICAL: "var(--color-danger)",
  SUSPICIOUS: "var(--color-warn)",
  WATCH: "var(--color-info)",
  NORMAL: "var(--color-good)",
  UNKNOWN: "var(--color-text-muted)",
  CPWF: "var(--color-cpwf)",
};

export default async function VesselsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed).vessels;

  const fleet = await fetchFleetSummary();
  const severityBySlug = new Map<string, Severity>();
  if (fleet) {
    for (const v of fleet.vessels) {
      severityBySlug.set(v.slug, v.severity);
    }
  }

  return (
    <section className="px-5 py-10 max-w-7xl mx-auto">
      <h1 className="text-3xl md:text-4xl font-bold">{t.title}</h1>
      <p className="text-[color:var(--color-text-muted)] mt-2 max-w-3xl">{t.lead}</p>

      <LiveStatusBanner locale={typed} />

      <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mt-10 mb-3">
        {t.embedTitle}
      </h2>
      <div className="relative rounded-md border border-[color:var(--color-border)] overflow-hidden bg-[color:var(--color-surface)]" style={{ height: "min(70vh, 620px)", minHeight: "420px" }}>
        {fleet ? (
          <FleetMap
            vessels={fleet.vessels}
            locale={typed}
            className="h-full w-full"
          />
        ) : (
          <div className="h-full flex items-center justify-center p-10">
            <div className="card p-6 max-w-lg bg-gradient-to-br from-[color:var(--color-warn)]/10 to-transparent border-[color:var(--color-warn)]/30">
              <p className="text-xs uppercase tracking-wider text-[color:var(--color-warn)] mb-2">
                ⚠ {t.embedNotConnectedTitle}
              </p>
              <p className="text-sm text-[color:var(--color-text-muted)]">{t.embedNotConnectedBody}</p>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      {fleet && (
        <div className="mt-3 flex items-center gap-x-5 gap-y-2 flex-wrap text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
          <LegendDot color="var(--color-danger)" label="CRITICAL" />
          <LegendDot color="var(--color-warn)" label="SUSPICIOUS" />
          <LegendDot color="var(--color-info)" label="WATCH" />
          <LegendDot color="var(--color-good)" label="NORMAL" />
          <LegendDot color="var(--color-cpwf)" label="CPWF" />
          <span className="opacity-60">·</span>
          <span className="opacity-60">{fleet.vessels.filter((v) => v.last_position).length} / {fleet.count} positions</span>
        </div>
      )}

      <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mt-12 mb-4">
        {t.fleetHeading}
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {VESSELS.map((v) => {
          const isCpwf = v.flag === "CPWF";
          const sev = severityBySlug.get(slugify(v.name));
          const dotColor = sev ? SEVERITY_DOT[sev] : SEVERITY_DOT.UNKNOWN;
          const card = (
            <div
              className={`card p-4 h-full flex items-start gap-4 ${
                isCpwf
                  ? "border-[color:var(--color-cpwf)]/40"
                  : "hover:border-[color:var(--color-accent)]/50 hover:translate-y-[-1px] transition-all"
              }`}
            >
              <span
                className="inline-block w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                style={{ background: dotColor }}
                aria-hidden
                title={sev ?? "UNKNOWN"}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base" aria-hidden>
                    {isCpwf ? "🦐" : flagEmoji(v.flag)}
                  </span>
                  <p className="font-bold truncate">{v.name}</p>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
                    {v.flag}
                  </span>
                  {v.imo && (
                    <span className="text-[10px] font-mono text-[color:var(--color-text-muted)]">
                      IMO {v.imo}
                    </span>
                  )}
                  {sev && sev !== "UNKNOWN" && sev !== "NORMAL" && sev !== "CPWF" && (
                    <span
                      className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border"
                      style={{ color: dotColor, borderColor: dotColor }}
                    >
                      {sev}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[color:var(--color-text-muted)] mt-1">{v.operator}</p>
                <p className="text-sm mt-1.5 line-clamp-2">{localized(v.notes, typed)}</p>
              </div>
            </div>
          );
          return (
            <li key={v.name}>
              {isCpwf ? (
                card
              ) : (
                <Link
                  href={`/${typed}/vessels/${slugify(v.name)}`}
                  className="block h-full"
                  aria-label={v.name}
                >
                  {card}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block w-2 h-2 rounded-full" style={{ background: color }} aria-hidden />
      {label}
    </span>
  );
}
