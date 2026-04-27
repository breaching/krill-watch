import Link from "next/link";
import { notFound } from "next/navigation";
import { VESSELS } from "@/data/vessels";
import { getDict, isLocale, localized, type Locale } from "@/lib/i18n";
import {
  fetchVesselTimeline,
  isWindowKey,
  windowToRange,
  type WindowKey,
} from "@/lib/krill-watch";
import { flagEmoji } from "@/lib/utils";
import { WindowSelector } from "@/components/map/WindowSelector";
import { VesselTrackMap } from "@/components/map/VesselTrackMap";
import { EventBadge } from "@/components/map/EventBadge";

function slugify(name: string): string {
  return name.toLowerCase().replace(/ /g, "_");
}

export default async function VesselDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ window?: string }>;
}) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed).vesselDetail;

  const vessel = VESSELS.find((v) => slugify(v.name) === slug);
  if (!vessel) notFound();

  const sp = await searchParams;
  const windowKey: WindowKey = isWindowKey(sp.window) ? sp.window : "7d";
  const { since, until } = windowToRange(windowKey);

  const timeline = await fetchVesselTimeline(slug, since, until);

  return (
    // Full-viewport workspace: nav above (sticky 3.5rem), this section owns
    // the rest of the screen so the map can fill it.
    <section className="h-[calc(100vh-3.5rem)] flex flex-col">
      {/* ---- Top strip: breadcrumb + identity + window selector --------- */}
      <header className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[color:var(--color-border)] bg-[color:var(--color-bg)]/80 backdrop-blur shrink-0">
        <div className="flex items-baseline gap-3 min-w-0">
          <Link
            href={`/${typed}/vessels`}
            className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] shrink-0"
          >
            {t.back}
          </Link>
          <span className="text-base shrink-0" aria-hidden>
            {flagEmoji(vessel.flag)}
          </span>
          <h1 className="text-lg md:text-xl font-bold truncate">{vessel.name}</h1>
          <span className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hidden sm:inline">
            {vessel.flag}
          </span>
          {vessel.imo && (
            <span className="text-xs font-mono text-[color:var(--color-text-muted)] hidden md:inline">
              IMO {vessel.imo}
            </span>
          )}
          <span className="text-xs text-[color:var(--color-text-muted)] hidden lg:inline truncate">
            · {vessel.operator}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {timeline?.decimated && (
            <span className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hidden md:inline">
              {t.decimatedNote.replace(/\.$/, "")} · {timeline.raw_count} {t.rawPointCount}
            </span>
          )}
          <WindowSelector current={windowKey} labels={t} />
        </div>
      </header>

      {/* ---- Workspace: map (left, fills) + sidebar (right) ------------- */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Map column */}
        <div className="relative flex-1 min-h-[50vh] lg:min-h-0 bg-[color:var(--color-surface)]">
          {timeline === null ? (
            <div className="absolute inset-0 flex items-center justify-center p-10">
              <div className="card p-6 max-w-lg bg-gradient-to-br from-[color:var(--color-warn)]/10 to-transparent border-[color:var(--color-warn)]/30">
                <p className="text-xs uppercase tracking-wider text-[color:var(--color-warn)] mb-2">
                  ⚠ {t.mapNotConnectedTitle}
                </p>
                <p className="text-sm text-[color:var(--color-text-muted)]">
                  {t.mapNotConnectedBody}
                </p>
              </div>
            </div>
          ) : (
            <VesselTrackMap
              positions={timeline.positions}
              events={timeline.events}
              labels={t}
              className="absolute inset-0 h-full w-full"
            />
          )}
        </div>

        {/* Sidebar — vessel notes + event log */}
        <aside className="w-full lg:w-[340px] xl:w-[380px] border-t lg:border-t-0 lg:border-l border-[color:var(--color-border)] overflow-y-auto bg-[color:var(--color-bg)] shrink-0">
          <div className="p-4 border-b border-[color:var(--color-border)]">
            <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
              {t.operator}
            </h2>
            <p className="text-sm font-bold mb-1">{vessel.operator}</p>
            <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed">
              {localized(vessel.notes, typed)}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs font-mono">
              {vessel.imo && (
                <>
                  <dt className="text-[color:var(--color-text-muted)] uppercase">IMO</dt>
                  <dd className="text-right">{vessel.imo}</dd>
                </>
              )}
              {timeline?.mmsi && (
                <>
                  <dt className="text-[color:var(--color-text-muted)] uppercase">MMSI</dt>
                  <dd className="text-right">{timeline.mmsi}</dd>
                </>
              )}
              <dt className="text-[color:var(--color-text-muted)] uppercase">{t.flag}</dt>
              <dd className="text-right">{vessel.flag}</dd>
            </dl>
          </div>

          <div className="p-4">
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)]">
                {t.eventLogHeading}
              </h2>
              {timeline && (
                <span className="text-[10px] font-mono text-[color:var(--color-text-muted)]">
                  {timeline.events.length}
                </span>
              )}
            </div>
            {timeline && timeline.events.length > 0 ? (
              <ul className="grid gap-2">
                {timeline.events.map((ev, i) => (
                  <EventBadge key={`${ev.ts}-${ev.event_type}-${i}`} event={ev} labels={t} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[color:var(--color-text-muted)]">{t.eventLogEmpty}</p>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
