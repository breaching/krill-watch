import type { IncidentSource } from "@/lib/incidents";
import type { Locale } from "@/lib/i18n";

type Props = {
  sources: IncidentSource[];
  locale: Locale;
};

const STRINGS = {
  fr: {
    heading: "Sources de cette détection",
    empty: "Aucune source externe attachée.",
  },
  en: {
    heading: "Sources for this detection",
    empty: "No external sources attached.",
  },
} as const;

const FALLBACK_SOURCES: Record<Locale, IncidentSource[]> = {
  fr: [
    {
      url: "https://aisstream.io/",
      title: "AIS public - feed AISStream.io",
    },
    {
      url: "https://globalfishingwatch.org/our-apis/",
      title: "Profils navires - Global Fishing Watch",
    },
    {
      url: "https://github.com/dubusalexispro/krill-watch",
      title: "Pipeline open-source - krill-watch",
    },
  ],
  en: [
    {
      url: "https://aisstream.io/",
      title: "Public AIS - AISStream.io feed",
    },
    {
      url: "https://globalfishingwatch.org/our-apis/",
      title: "Vessel profiles - Global Fishing Watch",
    },
    {
      url: "https://github.com/dubusalexispro/krill-watch",
      title: "Open-source pipeline - krill-watch",
    },
  ],
};

export function IncidentSources({ sources, locale }: Props) {
  const t = STRINGS[locale];
  // If the pipeline didn't attach explicit sources, fall back to the
  // canonical three: AIS feed, profile DB, code. Better than an empty
  // section on the public page.
  const list = sources.length > 0 ? sources : FALLBACK_SOURCES[locale];

  return (
    <section
      aria-labelledby="incident-sources-heading"
      className="rounded-2xl border border-[color:var(--color-border)] p-6 bg-[color:var(--color-surface)]"
    >
      <h2
        id="incident-sources-heading"
        className="text-lg font-bold tracking-tight mb-4"
      >
        {t.heading}
      </h2>
      <ol className="space-y-2 list-decimal list-inside text-sm">
        {list.map((s, i) => (
          <li key={`${s.url}-${i}`}>
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="text-[color:var(--color-accent)] underline hover:no-underline break-words"
            >
              {s.title}
            </a>
            <span aria-hidden className="ml-1 text-[color:var(--color-text-muted)]">
              ↗
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default IncidentSources;
