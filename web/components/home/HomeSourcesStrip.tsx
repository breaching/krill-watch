import type { Locale } from "@/lib/i18n";

const STRINGS = {
  fr: {
    eyebrow: "Données croisées en continu",
    body:
      "Aucune donnée privée. Toutes les détections croisent ces sources publiques, et chaque alerte cite la sienne.",
  },
  en: {
    eyebrow: "Cross-checked, continuously",
    body:
      "No private data. Every detection cross-references the public sources below, and each alert cites its own.",
  },
} as const;

type Source = {
  shortLabel: string;
  longLabel: { fr: string; en: string };
  url: string;
};

const SOURCES: Source[] = [
  {
    shortLabel: "CCAMLR",
    longLabel: {
      fr: "CCAMLR · Convention Antarctique",
      en: "CCAMLR · Antarctic Convention",
    },
    url: "https://www.ccamlr.org/",
  },
  {
    shortLabel: "GFW",
    longLabel: {
      fr: "Global Fishing Watch · encounters & gaps",
      en: "Global Fishing Watch · encounters & gaps",
    },
    url: "https://globalfishingwatch.org/",
  },
  {
    shortLabel: "AISStream",
    longLabel: {
      fr: "AISStream.io · AIS public en direct",
      en: "AISStream.io · public AIS feed",
    },
    url: "https://aisstream.io/",
  },
  {
    shortLabel: "Marine Regions",
    longLabel: {
      fr: "Marine Regions · ZEE & sanctuaires",
      en: "Marine Regions · EEZ & sanctuaries",
    },
    url: "https://www.marineregions.org/",
  },
  {
    shortLabel: "OpenSanctions",
    longLabel: {
      fr: "OpenSanctions · IUU, OFAC, EU, UN",
      en: "OpenSanctions · IUU, OFAC, EU, UN",
    },
    url: "https://www.opensanctions.org/",
  },
  {
    shortLabel: "IWC",
    longLabel: {
      fr: "IWC · Commission baleinière",
      en: "IWC · Whaling Commission",
    },
    url: "https://iwc.int/",
  },
];

export function HomeSourcesStrip({ locale }: { locale: Locale }) {
  const t = STRINGS[locale];
  return (
    <section
      aria-labelledby="home-sources-heading"
      className="border-y border-[color:var(--color-border)] bg-[color:var(--color-surface)]/40"
    >
      <div className="mx-auto max-w-6xl px-5 py-6 md:py-8 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-center">
        <div>
          <p
            id="home-sources-heading"
            className="font-mono uppercase tracking-wider text-xs text-[color:var(--color-accent)]"
          >
            {t.eyebrow}
          </p>
          <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed mt-2">
            {t.body}
          </p>
        </div>
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-3">
          {SOURCES.map((s) => (
            <li key={s.shortLabel}>
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                title={s.longLabel[locale]}
                className="group block rounded-md border border-[color:var(--color-border)] bg-[color:var(--color-bg)]/40 px-3 py-2 text-center hover:border-[color:var(--color-accent)]/60 hover:bg-[color:var(--color-surface)] transition-colors"
              >
                <span className="block font-mono uppercase tracking-wider text-[0.72rem] text-[color:var(--color-text)] group-hover:text-[color:var(--color-accent)]">
                  {s.shortLabel}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default HomeSourcesStrip;
