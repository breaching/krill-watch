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
    <section className="px-5 py-12 max-w-5xl mx-auto">
      <Link
        href={`/${typed}/vessels`}
        className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
      >
        {t.back}
      </Link>

      <header className="mt-4 flex items-baseline gap-3 flex-wrap">
        <span className="text-2xl" aria-hidden>
          {flagEmoji(vessel.flag)}
        </span>
        <h1 className="text-3xl md:text-4xl font-bold">{vessel.name}</h1>
        <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
          {vessel.flag}
        </span>
      </header>

      <dl className="mt-3 grid gap-1 text-sm text-[color:var(--color-text-muted)]">
        <div>
          <span className="font-mono text-xs uppercase tracking-wider">{t.operator}</span>
          {" · "}
          <span className="text-[color:var(--color-text)]">{vessel.operator}</span>
        </div>
        {vessel.imo && (
          <div>
            <span className="font-mono text-xs uppercase tracking-wider">{t.imo}</span>
            {" · "}
            <span className="font-mono">{vessel.imo}</span>
          </div>
        )}
        {timeline?.mmsi && (
          <div>
            <span className="font-mono text-xs uppercase tracking-wider">{t.mmsi}</span>
            {" · "}
            <span className="font-mono">{timeline.mmsi}</span>
          </div>
        )}
      </dl>

      <p className="mt-3 text-sm max-w-3xl">{localized(vessel.notes, typed)}</p>

      <div className="mt-8 flex items-center gap-4 flex-wrap">
        <WindowSelector current={windowKey} labels={t} />
        {timeline?.decimated && (
          <span className="text-xs text-[color:var(--color-text-muted)] font-mono">
            {t.decimatedNote} ({timeline.raw_count} {t.rawPointCount})
          </span>
        )}
      </div>

      <h2 className="mt-6 text-xs uppercase tracking-wider text-[color:var(--color-text-muted)]">
        {t.mapTitle}
      </h2>

      <div className="mt-3">
        {timeline === null ? (
          <div className="card p-6 bg-gradient-to-br from-[color:var(--color-warn)]/10 to-transparent border-[color:var(--color-warn)]/30">
            <p className="text-xs uppercase tracking-wider text-[color:var(--color-warn)] mb-2">
              ⚠ {t.mapNotConnectedTitle}
            </p>
            <p className="text-sm text-[color:var(--color-text-muted)] max-w-3xl">
              {t.mapNotConnectedBody}
            </p>
          </div>
        ) : (
          <VesselTrackMap
            positions={timeline.positions}
            events={timeline.events}
            labels={t}
          />
        )}
      </div>

      <h2 className="mt-10 text-xs uppercase tracking-wider text-[color:var(--color-text-muted)]">
        {t.eventLogHeading}
      </h2>
      {timeline && timeline.events.length > 0 ? (
        <ul className="mt-3 grid gap-2">
          {timeline.events.map((ev, i) => (
            <EventBadge key={`${ev.ts}-${ev.event_type}-${i}`} event={ev} labels={t} />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-[color:var(--color-text-muted)]">{t.eventLogEmpty}</p>
      )}
    </section>
  );
}
