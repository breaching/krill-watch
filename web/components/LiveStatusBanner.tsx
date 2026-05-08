import { fetchLiveStats } from "@/lib/krill-watch";
import { type Locale } from "@/lib/i18n";
import { Acronym } from "@/components/Acronym";
import { OfflineBanner } from "@/components/OfflineBanner";

// Mirror the /live LiveStatsOverlay threshold so the home banner and the
// tracker overlay disagree by at most 30 s of clock skew. If the freshest
// AIS position is older than this, the green "LIVE" pill is misleading —
// switch to a yellow "AIS FEED QUIET" treatment so a journalist landing on
// the home page knows the data is cold before clicking through.
const QUIET_THRESHOLD_MS = 6 * 60 * 60 * 1000;

// Server component. When the OSINT API is unreachable we fall back to a
// quiet "offline" pill rather than rendering nothing — the dashboard role
// is upfront about what it sees and what it doesn't.
export async function LiveStatusBanner({ locale }: { locale: Locale }) {
  const stats = await fetchLiveStats();
  if (!stats) return <OfflineBanner locale={locale} />;
  const url = `/${locale}/live`;

  const critical = stats.by_severity.CRITICAL ?? 0;
  const suspicious = stats.by_severity.SUSPICIOUS ?? 0;
  const watching = stats.by_severity.WATCH ?? 0;
  const lastSeenMs = stats.last_position_seen_at
    ? Date.parse(stats.last_position_seen_at)
    : null;
  const isQuiet =
    lastSeenMs != null &&
    Number.isFinite(lastSeenMs) &&
    Date.now() - lastSeenMs > QUIET_THRESHOLD_MS;
  const ago = stats.last_position_seen_at
    ? formatAgo(new Date(stats.last_position_seen_at), locale)
    : null;

  const labels = locale === "fr"
    ? {
        live: "EN DIRECT",
        quiet: "FLUX AIS CALME",
        tracked: "navires suivis",
        inMpaPrefix: "dans des ",
        inMpaSuffix: "",
        inBuffer: "dans une zone manchot",
        critical: "alertes CRITIQUES",
        suspicious: "alertes suspectes",
        watch: "à surveiller",
        seen: "Dernière position",
        cta: "Ouvrir le tracker krill-watch",
        source: "via krill-watch",
      }
    : {
        live: "LIVE",
        quiet: "AIS FEED QUIET",
        tracked: "vessels tracked",
        inMpaPrefix: "in ",
        inMpaSuffix: "s",
        inBuffer: "in penguin buffer",
        critical: "CRITICAL alerts",
        suspicious: "suspicious alerts",
        watch: "watch-listed",
        seen: "Last position",
        cta: "Open the krill-watch tracker",
        source: "via krill-watch",
      };

  return (
    <a
      href={url}
      className={
        isQuiet
          ? "block card p-5 mt-10 hover:translate-y-[-2px] transition-transform border-[color:var(--color-warn)]/40 bg-gradient-to-br from-[color:var(--color-warn)]/5 to-transparent"
          : "block card p-5 mt-10 hover:translate-y-[-2px] transition-transform border-[color:var(--color-info)]/40 bg-gradient-to-br from-[color:var(--color-info)]/5 to-transparent"
      }
    >
      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider">
        <span
          className={
            isQuiet
              ? "inline-block w-2 h-2 rounded-full bg-[color:var(--color-warn)]"
              : "inline-block w-2 h-2 rounded-full bg-[color:var(--color-good)] animate-pulse"
          }
          aria-hidden="true"
        />
        <span
          className={
            isQuiet
              ? "text-[color:var(--color-warn)]"
              : "text-[color:var(--color-good)]"
          }
        >
          {isQuiet ? labels.quiet : labels.live}
        </span>
        <span className="text-[color:var(--color-text-muted)]">{labels.source}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-8 gap-y-3 items-baseline">
        <Cell value={stats.tracked} label={labels.tracked} tone="info" />
        {critical > 0 && <Cell value={critical} label={labels.critical} tone="danger" />}
        {suspicious > 0 && <Cell value={suspicious} label={labels.suspicious} tone="warn" />}
        {watching > 0 && <Cell value={watching} label={labels.watch} tone="info" />}
        <Cell
          value={stats.in_mpa}
          label={
            <>
              {labels.inMpaPrefix}
              <Acronym term="MPA" locale={locale}>MPA</Acronym>
              {labels.inMpaSuffix}
            </>
          }
          tone="danger"
        />
        <Cell value={stats.in_penguin_buffer} label={labels.inBuffer} tone="warn" />
      </div>
      {ago && (
        <p className="mt-3 text-xs text-[color:var(--color-text-muted)]">
          {labels.seen} · {ago} → <span className="text-[color:var(--color-info)]">{labels.cta}</span>
        </p>
      )}
    </a>
  );
}

function Cell({
  value,
  label,
  tone,
}: {
  value: number;
  label: React.ReactNode;
  tone: "info" | "warn" | "danger";
}) {
  const color = {
    info: "var(--color-info)",
    warn: "var(--color-warn)",
    danger: "var(--color-danger)",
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
