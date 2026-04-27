import Link from "next/link";
import { notFound } from "next/navigation";
import { getDict, isLocale, type Locale } from "@/lib/i18n";
import {
  fetchTranshipments,
  type ScoredEncounter,
  type TranshipmentsEnvelope,
} from "@/lib/krill-watch";
import { TranshipmentFilters } from "./TranshipmentFilters";

const DAY_OPTIONS = [7, 14, 30] as const;
type DayKey = (typeof DAY_OPTIONS)[number];

const TIER_KEYS = ["", "FLAGGED", "CRITICAL"] as const;
type TierKey = (typeof TIER_KEYS)[number];

const TIER_COLOR: Record<ScoredEncounter["tier"], string> = {
  CRITICAL: "var(--color-danger)",
  FLAGGED: "var(--color-warn)",
  NORMAL: "var(--color-text-muted)",
};

function parseDays(raw: string | undefined): DayKey {
  const n = Number(raw);
  if (DAY_OPTIONS.includes(n as DayKey)) return n as DayKey;
  return 7;
}
function parseTier(raw: string | undefined): TierKey {
  return raw === "FLAGGED" || raw === "CRITICAL" ? raw : "";
}

export default async function TranshipmentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ days?: string; tier?: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed).transhipmentsPage;

  const sp = await searchParams;
  const days: DayKey = parseDays(sp.days);
  const tierFilter: TierKey = parseTier(sp.tier);

  const envelope = await fetchTranshipments(days, tierFilter ? { tier: tierFilter } : {});

  // Partition: §1 priority, §2 CCAMLR area, §3 below threshold.
  const all: ScoredEncounter[] = envelope?.encounters ?? [];
  const section1: ScoredEncounter[] = [];
  const section2: ScoredEncounter[] = [];
  const section3: ScoredEncounter[] = [];
  for (const e of all) {
    if (e.tier === "NORMAL") section3.push(e);
    else if (e.is_krill_priority) section1.push(e);
    else section2.push(e);
  }
  // Highest tier first within sections.
  const byScore = (a: ScoredEncounter, b: ScoredEncounter) => b.score - a.score;
  section1.sort(byScore);
  section2.sort(byScore);
  section3.sort(byScore);

  return (
    <section className="px-5 py-10 max-w-5xl mx-auto">
      <header className="flex items-baseline justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-2xl md:text-3xl font-bold">{t.title}</h1>
          <p className="mt-2 text-sm text-[color:var(--color-text-muted)] max-w-3xl">
            {t.lead}
          </p>
        </div>
        {envelope && (
          <span className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] shrink-0">
            {t.calibrationLabel} {envelope.summary.calibration_version}
          </span>
        )}
      </header>

      <div className="mt-5 flex items-center gap-4 flex-wrap">
        <TranshipmentFilters days={days} tier={tierFilter} labels={t} />
      </div>

      <div className="card mt-4 p-3 bg-gradient-to-br from-[color:var(--color-warn)]/10 to-transparent border-[color:var(--color-warn)]/30">
        <p className="text-xs text-[color:var(--color-text-muted)]">{t.disclaimer}</p>
      </div>

      {!envelope ? (
        <div className="card p-5 mt-6 bg-gradient-to-br from-[color:var(--color-warn)]/10 to-transparent border-[color:var(--color-warn)]/30">
          <p className="text-xs uppercase tracking-wider text-[color:var(--color-warn)] mb-1">
            ⚠ {t.apiOfflineTitle}
          </p>
          <p className="text-sm text-[color:var(--color-text-muted)]">{t.apiOfflineBody}</p>
        </div>
      ) : (
        <>
          <Summary envelope={envelope} t={t} />

          <SectionBlock
            heading={t.section1Heading}
            lead={t.section1Lead}
            encounters={section1}
            t={t}
            expandCritical
            emptyLabel={t.sectionEmpty}
          />
          <SectionBlock
            heading={t.section2Heading}
            lead={t.section2Lead}
            encounters={section2}
            t={t}
            expandCritical={false}
            emptyLabel={t.sectionEmpty}
          />
          <SectionBlock
            heading={t.section3Heading}
            lead={t.section3Lead}
            encounters={section3}
            t={t}
            expandCritical={false}
            emptyLabel={t.sectionEmpty}
          />
        </>
      )}

      <p className="mt-12 text-xs text-[color:var(--color-text-muted)]">
        ← <Link href={`/${typed}`} className="hover:text-[color:var(--color-text)]">{getDict(typed).home.title}</Link>
      </p>
    </section>
  );
}

function Summary({
  envelope,
  t,
}: {
  envelope: TranshipmentsEnvelope;
  t: ReturnType<typeof getDict>["transhipmentsPage"];
}) {
  const c = envelope.summary.counts;
  return (
    <section className="card p-5 mt-6">
      <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-4">
        {t.summaryHeading}
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <SummaryStat value={c.scanned} label={t.summaryScanned} tone="info" />
        <SummaryStat value={c.flagged} label={t.summaryFlagged} tone="warn" />
        <SummaryStat value={c.critical} label={t.summaryCritical} tone="danger" />
        <SummaryStat value={c.below_threshold} label={t.summaryBelow} tone="muted" />
      </div>
      <div className="mt-4 grid gap-1.5 text-xs">
        <div>
          <span className="font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
            {t.summaryOperators}:
          </span>{" "}
          {envelope.summary.operators_touched.length > 0
            ? envelope.summary.operators_touched.join(" · ")
            : "—"}
        </div>
        <div>
          <span className="font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
            {t.summaryIuu}:
          </span>{" "}
          {envelope.summary.iuu_appearances.length > 0
            ? envelope.summary.iuu_appearances.join(" · ")
            : "—"}
        </div>
      </div>
    </section>
  );
}

function SummaryStat({
  value,
  label,
  tone,
}: {
  value: number;
  label: string;
  tone: "info" | "warn" | "danger" | "muted";
}) {
  const color = {
    info: "var(--color-info)",
    warn: "var(--color-warn)",
    danger: "var(--color-danger)",
    muted: "var(--color-text-muted)",
  }[tone];
  return (
    <div>
      <p className="font-[family-name:var(--font-display)] text-3xl font-bold leading-none" style={{ color }}>
        {value}
      </p>
      <p className="text-xs text-[color:var(--color-text-muted)] mt-1">{label}</p>
    </div>
  );
}

function SectionBlock({
  heading,
  lead,
  encounters,
  t,
  expandCritical,
  emptyLabel,
}: {
  heading: string;
  lead: string;
  encounters: ScoredEncounter[];
  t: ReturnType<typeof getDict>["transhipmentsPage"];
  expandCritical: boolean;
  emptyLabel: string;
}) {
  return (
    <section className="mt-10">
      <h2 className="text-base font-bold border-b border-[color:var(--color-border)] pb-2 mb-1">
        {heading}{" "}
        <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
          ({encounters.length})
        </span>
      </h2>
      <p className="text-xs text-[color:var(--color-text-muted)] mb-4">{lead}</p>

      {encounters.length === 0 ? (
        <p className="text-sm text-[color:var(--color-text-muted)]">{emptyLabel}</p>
      ) : (
        <ul className="grid gap-2">
          {encounters.map((e) => (
            <EncounterCard
              key={e.encounter_id}
              encounter={e}
              t={t}
              expandCritical={expandCritical}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function EncounterCard({
  encounter,
  t,
  expandCritical,
}: {
  encounter: ScoredEncounter;
  t: ReturnType<typeof getDict>["transhipmentsPage"];
  expandCritical: boolean;
}) {
  const tone = TIER_COLOR[encounter.tier];
  const start = encounter.start_utc ? new Date(encounter.start_utc) : null;
  const startStr = start ? start.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—";
  const triggered = encounter.signals.filter((s) => s.triggered);
  return (
    <li>
      <details
        className="card border-l-4 px-4 py-3"
        style={{ borderLeftColor: tone }}
        open={expandCritical && encounter.tier === "CRITICAL"}
      >
        <summary className="cursor-pointer flex items-center justify-between gap-3 list-none">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border"
                style={{ color: tone, borderColor: tone }}
              >
                {encounter.tier} · {encounter.score.toFixed(2)}
              </span>
              <span className="font-bold text-sm truncate">
                {encounter.vessel_a.name ?? "Vessel A"}
                <span className="text-[color:var(--color-text-muted)] mx-1.5">×</span>
                {encounter.vessel_b.name ?? "Vessel B"}
              </span>
            </div>
            <div className="mt-1 text-[11px] font-mono text-[color:var(--color-text-muted)]">
              {startStr}
              {" · "}
              {encounter.duration_h.toFixed(1)} h {t.durationLabel}
              {encounter.subarea ? ` · ${t.subareaLabel} ${encounter.subarea}` : ""}
              {encounter.lat !== null && encounter.lon !== null
                ? ` · ${encounter.lat.toFixed(2)}, ${encounter.lon.toFixed(2)}`
                : ""}
            </div>
          </div>
        </summary>

        {/* Signals table */}
        <div className="mt-3">
          <h3 className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mb-1.5">
            {t.signalsHeading}
          </h3>
          <table className="w-full text-xs">
            <tbody>
              {encounter.signals.map((s) => (
                <tr key={s.id} className="border-b border-[color:var(--color-border)]/40 last:border-0">
                  <td className="py-1 w-4">{s.triggered ? "✓" : "·"}</td>
                  <td className="py-1">{s.label}</td>
                  <td className="py-1 text-right font-mono">
                    {s.triggered ? `+${s.weight.toFixed(2)}` : "—"}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-[color:var(--color-border)] font-bold">
                <td></td>
                <td className="py-1.5">Total</td>
                <td className="py-1.5 text-right font-mono">{encounter.score.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {encounter.notes.length > 0 && (
          <div className="mt-3">
            <h3 className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mb-1.5">
              {t.notesHeading}
            </h3>
            <ul className="text-xs text-[color:var(--color-text-muted)] grid gap-0.5">
              {encounter.notes.map((n, i) => (
                <li key={i}>· {n}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Sources from the triggered signals */}
        <div className="mt-3">
          <h3 className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mb-1.5">
            {t.sourcesHeading}
          </h3>
          <ul className="text-xs grid gap-0.5">
            {triggered.map((s, i) =>
              s.source_url ? (
                <li key={`${s.id}-${i}`}>
                  <a
                    href={s.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[color:var(--color-info)] hover:underline"
                  >
                    {s.source_ref || s.source_url}
                  </a>
                </li>
              ) : (
                <li key={`${s.id}-${i}`} className="text-[color:var(--color-text-muted)]">
                  {s.source_ref}
                </li>
              ),
            )}
          </ul>
        </div>
      </details>
    </li>
  );
}
