import { type Locale, getDict } from "@/lib/i18n";
import type { Incident } from "@/lib/krill-watch";

type Props = {
  incidents: Incident[];
  locale: Locale;
};

function confidenceLabel(
  c: string,
  t: ReturnType<typeof getDict>["vesselDetail"],
): string {
  if (c === "HIGH") return t.incidentConfidenceHigh;
  if (c === "MEDIUM") return t.incidentConfidenceMedium;
  return t.incidentConfidenceLow;
}

function confidenceTone(c: string): "good" | "warn" | "info" {
  if (c === "HIGH") return "good";
  if (c === "MEDIUM") return "warn";
  return "info";
}

// Curated incidents in `config/incidents.json` carry both English (canonical)
// and optional French (`title_fr`/`summary_fr`) copy. On /fr we render the
// French variant when available; otherwise we fall back to English and badge
// the card with `Source · EN` so the reader knows the body is untranslated.
const SOURCE_LANG_FALLBACK_BADGE: Record<Locale, string | null> = {
  fr: "Source · EN",
  en: null,
};

export function IncidentList({ incidents, locale }: Props) {
  const t = getDict(locale).vesselDetail;
  if (incidents.length === 0) {
    return (
      <div className="card card-static p-5 text-sm text-[color:var(--color-text-muted)]">
        {t.incidentsEmpty}
      </div>
    );
  }
  // Most recent first, then by id for determinism.
  const sorted = [...incidents].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.id.localeCompare(b.id);
  });
  return (
    <ul className="space-y-3">
      {sorted.map((inc) => {
        const useFr = locale === "fr" && Boolean(inc.title_fr || inc.summary_fr);
        const title = useFr && inc.title_fr ? inc.title_fr : inc.title;
        const summary = useFr && inc.summary_fr ? inc.summary_fr : inc.summary;
        const showFallbackBadge = locale === "fr" && !inc.title_fr && !inc.summary_fr;
        return (
        <li key={inc.id}>
          <article className="card card-static p-5">
            <header className="flex flex-wrap items-baseline justify-between gap-3">
              <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
                {inc.date}
              </p>
              <div className="flex items-center gap-1.5">
                {showFallbackBadge && SOURCE_LANG_FALLBACK_BADGE[locale] ? (
                  <span
                    className="text-[0.6rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border border-[color:var(--color-border)] text-[color:var(--color-text-muted)]"
                    title={SOURCE_LANG_FALLBACK_BADGE[locale] ?? undefined}
                  >
                    {SOURCE_LANG_FALLBACK_BADGE[locale]}
                  </span>
                ) : null}
                <span className={`tag tag-${confidenceTone(inc.confidence)} text-[0.65rem]`}>
                  {confidenceLabel(inc.confidence, t)}
                </span>
              </div>
            </header>
            <h3 className="font-bold mt-1 leading-snug">{title}</h3>
            <p className="text-sm text-[color:var(--color-text-muted)] mt-2 leading-relaxed">
              {summary}
            </p>
            {(inc.tags ?? []).length > 0 && (
              <ul className="flex flex-wrap gap-1.5 mt-3">
                {(inc.tags ?? []).map((tag) => (
                  <li
                    key={tag}
                    className="text-[0.65rem] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-[color:var(--color-surface-2)] text-[color:var(--color-text-muted)]"
                  >
                    {tag}
                  </li>
                ))}
              </ul>
            )}
            {(inc.source_urls ?? []).length > 0 && (
              <p className="mt-3 text-xs">
                <span className="font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mr-2">
                  {t.incidentSourcesLabel} ({(inc.source_urls ?? []).length})
                </span>
                {(inc.source_urls ?? []).map((url, i) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[color:var(--color-info)] hover:underline mr-2"
                  >
                    [{i + 1}] ↗
                  </a>
                ))}
              </p>
            )}
          </article>
        </li>
        );
      })}
    </ul>
  );
}
