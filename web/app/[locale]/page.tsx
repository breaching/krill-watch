import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, getDict, type Locale } from "@/lib/i18n";
import { LiveStatusBanner } from "@/components/LiveStatusBanner";
import {
  fetchFleetSummary,
  fetchRecentEvents,
  fetchTranshipments,
  type FleetVesselSummary,
  type ScoredEncounter,
  type Severity,
  type VesselEvent,
} from "@/lib/krill-watch";
import { flagEmoji } from "@/lib/utils";
import { eventTone } from "@/components/map/EventBadge";

const SEVERITY_DOT: Record<Severity, string> = {
  CRITICAL: "var(--color-danger)",
  SUSPICIOUS: "var(--color-warn)",
  WATCH: "var(--color-info)",
  NORMAL: "var(--color-good)",
  UNKNOWN: "var(--color-text-muted)",
  CPWF: "var(--color-cpwf)",
};

const TIER_COLOR: Record<ScoredEncounter["tier"], string> = {
  CRITICAL: "var(--color-danger)",
  FLAGGED: "var(--color-warn)",
  NORMAL: "var(--color-text-muted)",
};

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed);

  const [fleet, transhipments, events] = await Promise.all([
    fetchFleetSummary(),
    fetchTranshipments(7),
    fetchRecentEvents(15),
  ]);

  const apiOffline = !fleet && !transhipments && !events;
  const alertVessels = (fleet?.vessels ?? [])
    .filter((v) => v.severity === "CRITICAL" || v.severity === "SUSPICIOUS")
    .sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
  const flaggedEncounters = (transhipments?.encounters ?? [])
    .filter((e) => e.tier === "CRITICAL" || e.tier === "FLAGGED")
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  const recentEvents = (events?.events ?? []).slice(0, 8);

  const triageEmpty =
    alertVessels.length === 0 &&
    flaggedEncounters.length === 0 &&
    recentEvents.length === 0;

  return (
    <section className="px-5 pt-10 pb-20 max-w-6xl mx-auto">
      {/* Hero strip */}
      <div className="flex items-baseline justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] border border-[color:var(--color-border)] rounded-full px-2.5 py-0.5">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-accent)]" />
            {t.home.badge}
          </p>
          <h1 className="mt-3 text-2xl md:text-3xl font-bold leading-tight max-w-3xl">
            {t.home.title}
          </h1>
          <p className="mt-2 text-sm text-[color:var(--color-text-muted)] max-w-3xl">
            {t.home.subtitle}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href={`/${typed}/vessels`}
            className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 border border-[color:var(--color-border)] rounded hover:border-[color:var(--color-accent)]/50"
          >
            {t.home.seeFleet}
          </Link>
          <Link
            href={`/${typed}/transhipments`}
            className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 border border-[color:var(--color-border)] rounded hover:border-[color:var(--color-accent)]/50"
          >
            {t.home.seeTranshipments}
          </Link>
        </div>
      </div>

      <LiveStatusBanner locale={typed} />

      {apiOffline && (
        <div className="card p-5 mt-6 bg-gradient-to-br from-[color:var(--color-warn)]/10 to-transparent border-[color:var(--color-warn)]/30">
          <p className="text-xs uppercase tracking-wider text-[color:var(--color-warn)] mb-1">
            ⚠ {t.home.apiOfflineTitle}
          </p>
          <p className="text-sm text-[color:var(--color-text-muted)]">
            {t.home.apiOfflineBody}
          </p>
        </div>
      )}

      {triageEmpty && !apiOffline ? (
        <p className="mt-10 text-sm text-[color:var(--color-text-muted)]">
          {t.home.triageEmpty}
        </p>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {/* Active alerts on the fleet */}
          <section>
            <SectionHeader
              title={t.home.activeAlertsHeading}
              cta={alertVessels.length > 0 ? { href: `/${typed}/vessels`, label: t.home.seeAll } : undefined}
            />
            {alertVessels.length === 0 ? (
              <EmptyState body={t.home.triageEmpty} />
            ) : (
              <ul className="grid gap-2">
                {alertVessels.slice(0, 6).map((v) => (
                  <AlertVesselCard key={v.slug} vessel={v} locale={typed} />
                ))}
              </ul>
            )}
          </section>

          {/* Recent transhipments */}
          <section>
            <SectionHeader
              title={t.home.recentTranshipmentsHeading}
              cta={
                transhipments
                  ? { href: `/${typed}/transhipments`, label: t.home.seeAll }
                  : undefined
              }
            />
            {flaggedEncounters.length === 0 ? (
              <EmptyState body={t.home.triageEmpty} />
            ) : (
              <ul className="grid gap-2">
                {flaggedEncounters.map((e) => (
                  <EncounterRow key={e.encounter_id} encounter={e} locale={typed} />
                ))}
              </ul>
            )}
          </section>

          {/* Recent events log */}
          <section className="lg:col-span-2">
            <SectionHeader title={t.home.recentEventsHeading} />
            {recentEvents.length === 0 ? (
              <EmptyState body={t.home.triageEmpty} />
            ) : (
              <ul className="grid gap-1.5">
                {recentEvents.map((ev, i) => (
                  <EventRow key={`${ev.ts}-${i}`} event={ev} />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Method footer */}
      <div className="mt-16 grid gap-4 md:grid-cols-2">
        <article className="card p-5">
          <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
            {t.home.scopeHeading}
          </h2>
          <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed">
            {t.home.scopeBody}
          </p>
        </article>
        <article className="card p-5">
          <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
            {t.home.disclaimerHeading}
          </h2>
          <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed">
            {t.home.disclaimerBody}
          </p>
        </article>
      </div>
    </section>
  );
}

function severityRank(s: Severity): number {
  return s === "CRITICAL" ? 4 : s === "SUSPICIOUS" ? 3 : s === "WATCH" ? 2 : s === "NORMAL" ? 1 : 0;
}

function SectionHeader({ title, cta }: { title: string; cta?: { href: string; label: string } }) {
  return (
    <div className="flex items-baseline justify-between mb-3">
      <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)]">
        {title}
      </h2>
      {cta && (
        <Link
          href={cta.href}
          className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-accent)]"
        >
          {cta.label}
        </Link>
      )}
    </div>
  );
}

function EmptyState({ body }: { body: string }) {
  return <p className="text-sm text-[color:var(--color-text-muted)]">{body}</p>;
}

function AlertVesselCard({ vessel, locale }: { vessel: FleetVesselSummary; locale: Locale }) {
  const dot = SEVERITY_DOT[vessel.severity] ?? SEVERITY_DOT.UNKNOWN;
  const zones = (vessel.current_zones || []).slice(0, 3).join(" · ");
  return (
    <li>
      <Link
        href={`/${locale}/vessels/${vessel.slug}`}
        className="card p-3 flex items-start gap-3 hover:border-[color:var(--color-accent)]/50"
      >
        <span
          className="inline-block w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
          style={{ background: dot }}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span aria-hidden>{flagEmoji(vessel.flag)}</span>
            <span className="font-bold truncate">{vessel.name}</span>
            <span
              className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border"
              style={{ color: dot, borderColor: dot }}
            >
              {vessel.severity}
            </span>
          </div>
          <p className="text-xs text-[color:var(--color-text-muted)] mt-1 truncate">
            {vessel.operator}
          </p>
          {zones && (
            <p className="text-[11px] font-mono text-[color:var(--color-text-muted)] mt-1 truncate">
              {zones}
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}

function EncounterRow({ encounter, locale: _locale }: { encounter: ScoredEncounter; locale: Locale }) {
  const tone = TIER_COLOR[encounter.tier];
  const start = encounter.start_utc ? new Date(encounter.start_utc) : null;
  const dateStr = start ? start.toISOString().slice(0, 10) : "—";
  return (
    <li className="card p-3 flex items-start gap-3">
      <span
        className="inline-block w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
        style={{ background: tone }}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border"
            style={{ color: tone, borderColor: tone }}
          >
            {encounter.tier} · {encounter.score.toFixed(2)}
          </span>
          <span className="font-bold truncate text-sm">
            {encounter.vessel_a.name ?? "Vessel A"}
            <span className="text-[color:var(--color-text-muted)] mx-1.5">×</span>
            {encounter.vessel_b.name ?? "Vessel B"}
          </span>
        </div>
        <p className="text-[11px] font-mono text-[color:var(--color-text-muted)] mt-1">
          {dateStr}
          {encounter.subarea ? ` · CCAMLR ${encounter.subarea}` : ""}
          {` · ${encounter.duration_h.toFixed(1)} h`}
        </p>
      </div>
    </li>
  );
}

function EventRow({ event }: { event: VesselEvent }) {
  const tone = eventTone(event.event_type);
  const ts = event.ts ? new Date(event.ts) : null;
  const tsStr = ts ? ts.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—";
  return (
    <li className="flex items-baseline gap-3 text-sm py-1.5 border-b border-[color:var(--color-border)]/40">
      <span
        className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
        style={{ background: tone.color }}
        aria-hidden
      />
      <span className="font-mono text-[11px] text-[color:var(--color-text-muted)] shrink-0 w-32">
        {tsStr}
      </span>
      <span className="font-medium truncate">{(event as VesselEvent & { vessel_name?: string }).vessel_name ?? event.event_type}</span>
      <span className="text-xs text-[color:var(--color-text-muted)] truncate">
        {event.event_type}
        {event.zone_name ? ` · ${event.zone_name}` : ""}
        {event.severity ? ` · ${event.severity}` : ""}
      </span>
    </li>
  );
}
