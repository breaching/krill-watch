import type { Locale } from "@/lib/i18n";

type Source = {
  label: string;
  url: string;
  note?: string;
};

type Props = {
  locale: Locale;
  sources: Source[];
};

const HEADING = {
  fr: { title: "Sources & registres", lead: "Tout est publiquement vérifiable." },
  en: { title: "Sources & registries", lead: "Everything is publicly verifiable." },
} as const;

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function CampaignSourcesList({ locale, sources }: Props) {
  const t = HEADING[locale];
  if (sources.length === 0) {
    return (
      <section className="px-5 py-16 max-w-3xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold mb-1">{t.title}</h2>
        <p className="text-sm text-[color:var(--color-text-muted)]">
          {locale === "fr"
            ? "Sources à venir."
            : "Sources coming soon."}
        </p>
      </section>
    );
  }
  return (
    <section className="px-5 py-16 max-w-3xl mx-auto">
      <h2 className="text-2xl md:text-3xl font-bold mb-1">{t.title}</h2>
      <p className="text-[color:var(--color-text-muted)] mb-6">{t.lead}</p>
      <ul className="space-y-2 text-sm">
        {sources.map((s) => (
          <li key={s.url} className="flex items-baseline gap-3">
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[color:var(--color-accent)] hover:underline"
            >
              {host(s.url)}
            </a>
            <span className="text-[color:var(--color-text)]">{s.label}</span>
            {s.note ? (
              <span className="text-[0.7rem] font-mono text-[color:var(--color-text-muted)]">
                {s.note}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default CampaignSourcesList;
