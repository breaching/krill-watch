import { fetchVesselSummaries } from "@/lib/krill-watch";
import { apiBaseUrl } from "@/lib/krill-watch";
import { getCampaignVessels, type CampaignSlug } from "@/lib/campaigns";
import type { Locale } from "@/lib/i18n";

type Props = { slug: CampaignSlug; locale: Locale };

type ApiEvent = {
  id: number | string;
  vessel_slug: string;
  vessel_name?: string | null;
  ts: string;
  event_type: string;
  zone_name?: string | null;
  zone_id?: string | null;
  severity?: string | null;
};

const HEADING = {
  fr: {
    title: "Chronologie 90 jours",
    lead: "Événements clés détectés sur la flotte de la campagne.",
    empty: "Aucun événement notable sur les 90 derniers jours.",
  },
  en: {
    title: "90-day timeline",
    lead: "Key events detected on the campaign fleet.",
    empty: "No notable events in the last 90 days.",
  },
} as const;

async function fetchCampaignEvents(slugs: string[]): Promise<ApiEvent[]> {
  const base = apiBaseUrl();
  if (!base || slugs.length === 0) return [];
  try {
    // /api/events accepts ?vessel=<slug>; fan out and merge to keep the
    // backend contract stable. 90 days = ~14 days * 7 vessels worst-case.
    // (Earlier this used ?slug=, which the backend silently ignores -
    // every fan-out returned the same global event list, producing N×
    // duplicates in the timeline.)
    const all: ApiEvent[] = [];
    const seen = new Set<string>();
    for (const s of slugs) {
      const r = await fetch(`${base}/api/events?vessel=${encodeURIComponent(s)}&days=90`, {
        next: { revalidate: 300, tags: [`campaign-events-${s}`] },
      });
      if (!r.ok) continue;
      const data = (await r.json()) as { events?: ApiEvent[] } | ApiEvent[];
      const list = Array.isArray(data) ? data : data.events ?? [];
      for (const ev of list) {
        // Dedupe defensively even if a future API change returns shared
        // events for multiple vessels in a single response.
        const k = `${ev.vessel_slug}-${ev.id}-${ev.ts}`;
        if (seen.has(k)) continue;
        seen.add(k);
        all.push(ev);
      }
    }
    all.sort((a, b) => (b.ts || "").localeCompare(a.ts || ""));
    return all.slice(0, 40);
  } catch {
    return [];
  }
}

function formatTs(ts: string, locale: Locale): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function CampaignTimeline({ slug, locale }: Props) {
  const all = await fetchVesselSummaries();
  const vessels = getCampaignVessels(slug, all);
  const events = await fetchCampaignEvents(vessels.map((v) => v.slug));
  const t = HEADING[locale];

  return (
    <section className="px-5 py-16 max-w-3xl mx-auto">
      <h2 className="text-2xl md:text-3xl font-bold mb-1">{t.title}</h2>
      <p className="text-[color:var(--color-text-muted)] mb-6">{t.lead}</p>
      {events.length === 0 ? (
        <p className="text-sm text-[color:var(--color-text-muted)]">{t.empty}</p>
      ) : (
        <ol className="space-y-2 font-mono text-[0.78rem] leading-relaxed border border-[color:var(--color-border)] rounded-md bg-[color:var(--color-bg)] divide-y divide-[color:var(--color-border)]">
          {events.map((e) => (
            <li key={`${e.vessel_slug}-${e.id}-${e.ts}`} className="px-3 py-1.5">
              <span className="text-[color:var(--color-text-muted)]">
                {formatTs(e.ts, locale)}
              </span>
              <span className="mx-2 text-[color:var(--color-accent)]">
                {e.event_type}
              </span>
              <span className="text-[color:var(--color-text)]">
                {e.vessel_name ?? e.vessel_slug}
                {e.zone_name || e.zone_id ? ` · ${e.zone_name ?? e.zone_id}` : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default CampaignTimeline;
