import { fetchHealth } from "@/lib/krill-watch";
import { type Locale, getDict } from "@/lib/i18n";

// Forensic transparency pill for the footer: shows whether the OSINT API
// is live, the freshness of the GFW snapshot, and whether the AIS feed is
// active. Hidden entirely when the API can't be reached - the OfflineBanner
// covers that case at the top of the page.
export async function HealthPill({ locale }: { locale: Locale }) {
  const t = getDict(locale).footer.health;
  const health = await fetchHealth();

  if (!health) {
    return (
      <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-block w-1.5 h-1.5 rounded-full"
          style={{ background: "var(--color-warn)" }}
        />
        {t.offline}
      </p>
    );
  }

  const gfwAgeLabel = health.gfw.snapshot_at
    ? formatGfwAge(new Date(health.gfw.snapshot_at), locale)
    : null;
  const ais = health.ais_stream.configured ? t.aisLive : t.aisOff;

  return (
    <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-block w-1.5 h-1.5 rounded-full"
          style={{ background: "var(--color-good)" }}
        />
        {t.online}
      </span>
      <span aria-hidden>·</span>
      <span title={health.gfw.snapshot_at ?? ""}>
        {t.gfwAge}: {gfwAgeLabel ?? "-"}
      </span>
      <span aria-hidden>·</span>
      <span>{ais}</span>
      <span aria-hidden>·</span>
      <span>{t.version} {health.version}</span>
    </p>
  );
}

function formatGfwAge(date: Date, locale: Locale): string {
  const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (locale === "fr") {
    if (days >= 1) return `${days} j`;
    if (hours >= 1) return `${hours} h`;
    if (minutes >= 1) return `${minutes} min`;
    return `${seconds} s`;
  }
  if (days >= 1) return `${days}d`;
  if (hours >= 1) return `${hours}h`;
  if (minutes >= 1) return `${minutes}m`;
  return `${seconds}s`;
}
