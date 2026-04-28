import Link from "next/link";
import { fetchTopAlerts, type VesselSummary } from "@/lib/krill-watch";
import { type Locale, getDict } from "@/lib/i18n";
import { flagEmoji } from "@/lib/utils";
import { VESSELS, type VesselMission } from "@/data/vessels";
import { slugify } from "@/lib/utils";
import { MissionBadge } from "@/components/MissionBadge";
import { SeverityBadge, type Severity } from "@/components/SeverityBadge";

const KNOWN_SEVERITIES: ReadonlySet<string> = new Set([
  "CRITICAL",
  "SUSPICIOUS",
  "WATCH",
  "NORMAL",
]);

function asSeverity(s: string): Severity {
  return KNOWN_SEVERITIES.has(s) ? (s as Severity) : "WATCH";
}

function missionFor(slug: string): VesselMission | null {
  const v = VESSELS.find((x) => slugify(x.name) === slug);
  return v?.mission ?? null;
}

export async function ActiveAlertsStrip({ locale }: { locale: Locale }) {
  const t = getDict(locale).home;
  const alerts: VesselSummary[] = await fetchTopAlerts(3);

  return (
    <section className="px-5 py-16 max-w-6xl mx-auto">
      <div className="flex items-baseline justify-between gap-4 flex-wrap mb-1">
        <h2 className="text-2xl md:text-3xl font-bold">{t.alertsHeading}</h2>
        <Link
          href={`/${locale}/vessels`}
          className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
        >
          {t.alertsViewAll}
        </Link>
      </div>
      <p className="text-[color:var(--color-text-muted)] max-w-3xl mb-6">
        {t.alertsLead}
      </p>

      {alerts.length === 0 ? (
        <div
          className="card card-static p-6 text-sm text-[color:var(--color-text-muted)]"
          role="status"
        >
          {t.alertsEmpty}
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-3">
          {alerts.map((a) => (
            <li key={a.slug}>
              <AlertCard alert={a} locale={locale} t={t} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AlertCard({
  alert,
  locale,
  t,
}: {
  alert: VesselSummary;
  locale: Locale;
  t: ReturnType<typeof getDict>["home"];
}) {
  const mission = missionFor(alert.slug);
  const seenAgo = alert.last_seen
    ? formatAgo(new Date(alert.last_seen), locale)
    : null;
  return (
    <Link
      href={`/${locale}/vessels/${alert.slug}`}
      className="card p-4 block hover:translate-y-[-2px] transition-transform h-full"
    >
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-base" aria-hidden>
          {alert.flag ? flagEmoji(alert.flag) : "🏳️"}
        </span>
        <p className="font-bold truncate">{alert.name}</p>
      </div>
      <div className="mt-2 flex items-center gap-2 flex-wrap">
        <SeverityBadge severity={asSeverity(alert.severity)} locale={locale} />
        {mission && <MissionBadge mission={mission} locale={locale} />}
      </div>
      {alert.current_zones.length > 0 && (
        <p className="mt-3 text-xs text-[color:var(--color-text-muted)] font-mono uppercase tracking-wider truncate">
          {alert.current_zones.slice(0, 2).join(" · ")}
        </p>
      )}
      {seenAgo && (
        <p className="mt-2 text-xs text-[color:var(--color-text-muted)]">
          {t.alertsSeenAgo} · {seenAgo}
        </p>
      )}
    </Link>
  );
}

function formatAgo(date: Date, locale: Locale): string {
  const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (locale === "fr") {
    if (days >= 1) return `il y a ${days} j`;
    if (hours >= 1) return `il y a ${hours} h`;
    if (minutes >= 1) return `il y a ${minutes} min`;
    return `il y a ${seconds} s`;
  }
  if (days >= 1) return `${days}d ago`;
  if (hours >= 1) return `${hours}h ago`;
  if (minutes >= 1) return `${minutes}m ago`;
  return `${seconds}s ago`;
}
