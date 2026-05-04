import Image from "next/image";
import {
  fetchVesselOperatorBackground,
  type VesselOperatorBackgroundResponse,
} from "@/lib/krill-watch";
import type { Locale } from "@/lib/i18n";

const STRINGS = {
  fr: {
    heading: "Contexte opérateur",
    facts: "Faits structurés",
    extract: "Résumé Wikipedia",
    poweredBy: "Données fournies par",
    country: "Pays",
    headquarters: "Siège social",
    founded: "Fondé",
    parent: "Organisation mère",
    industry: "Secteur",
    website: "Site officiel",
    ticker: "Ticker",
    opencorporates: "OpenCorporates",
    wikidata: "Fiche Wikidata",
    wikipedia: "Article Wikipedia",
  },
  en: {
    heading: "Operator background",
    facts: "Structured facts",
    extract: "Wikipedia summary",
    poweredBy: "Powered by",
    country: "Country",
    headquarters: "Headquarters",
    founded: "Founded",
    parent: "Parent organisation",
    industry: "Industry",
    website: "Official website",
    ticker: "Ticker",
    opencorporates: "OpenCorporates",
    wikidata: "Wikidata entry",
    wikipedia: "Wikipedia article",
  },
} as const;

function FactRow({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href?: string;
}) {
  return (
    <div className="flex items-baseline gap-3 text-sm">
      <span className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] w-32 flex-shrink-0">
        {label}
      </span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="text-[color:var(--color-text)] hover:text-[color:var(--color-accent)] hover:underline truncate"
        >
          {value}
        </a>
      ) : (
        <span className="text-[color:var(--color-text)]">{value}</span>
      )}
    </div>
  );
}

// Server component — async fetch, SSR render. Returns null when the
// upstream is unreachable or the operator has no Wikidata page so the
// vessel page does not show an empty box.
//
// `prefetched` lets the parent page parallelise this fetch alongside
// the other vessel-detail calls (Promise.all) and pass the result in
// directly, instead of paying a serial round-trip when this component
// is rendered. When unset we fall back to fetching ourselves so the
// component remains usable in isolation.
export async function OperatorBackgroundSection({
  slug,
  locale,
  prefetched,
}: {
  slug: string;
  locale: Locale;
  prefetched?: VesselOperatorBackgroundResponse | null;
}) {
  const data =
    prefetched !== undefined
      ? prefetched
      : await fetchVesselOperatorBackground(slug);
  const t = STRINGS[locale];
  if (!data || !data.background) return null;
  const bg = data.background;

  // Hide entirely when there is no signal at all — neither Wikidata nor
  // Wikipedia returned anything useful for this operator.
  const hasFacts =
    bg.country ||
    bg.headquarters ||
    bg.founded ||
    bg.parent_organisation ||
    bg.industry ||
    bg.website ||
    bg.ticker ||
    bg.opencorporates_id ||
    bg.wikidata_id;
  const hasExtract = bg.wikipedia_extract;
  if (!hasFacts && !hasExtract) return null;

  const operatorLabel = bg.label ?? data.operator ?? "";

  return (
    <section className="mt-12">
      <div className="flex items-baseline justify-between gap-4 flex-wrap mb-4">
        <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] font-mono">
          {t.heading}
        </h2>
        <p className="text-[0.7rem] font-mono text-[color:var(--color-text-muted)]">
          {t.poweredBy}{" "}
          <a
            href="https://www.wikidata.org/"
            target="_blank"
            rel="noreferrer"
            className="text-[color:var(--color-accent)] hover:underline"
          >
            Wikidata
          </a>
          {" + "}
          <a
            href="https://en.wikipedia.org/"
            target="_blank"
            rel="noreferrer"
            className="text-[color:var(--color-accent)] hover:underline"
          >
            Wikipedia
          </a>
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Operator name + Wikipedia thumbnail */}
        <div className="md:col-span-1">
          <div className="card p-4">
            {bg.wikipedia_thumbnail && (
              // Wikimedia thumbnails are stable URLs and we don't know
              // the dimensions ahead of time — `unoptimized` keeps the
              // payload fetched directly from upstream while still
              // benefiting from `loading="lazy"` and an explicit aspect
              // ratio (no CLS). Hosts allowed via next.config.ts.
              <Image
                src={bg.wikipedia_thumbnail}
                alt={operatorLabel}
                width={320}
                height={180}
                unoptimized
                className="w-full rounded-lg mb-3 object-cover h-auto"
                style={{ maxHeight: 180 }}
              />
            )}
            <p className="font-bold text-base">{operatorLabel}</p>
            {bg.description && (
              <p className="text-sm text-[color:var(--color-text-muted)] mt-1">
                {bg.description}
              </p>
            )}
            <div className="flex flex-wrap gap-2 mt-3">
              {bg.wikidata_url && (
                <a
                  href={bg.wikidata_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
                >
                  {t.wikidata} ↗
                </a>
              )}
              {bg.wikipedia_url && (
                <a
                  href={bg.wikipedia_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
                >
                  {t.wikipedia} ↗
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Structured facts */}
        <div className="md:col-span-1">
          <h3 className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
            {t.facts}
          </h3>
          <div className="space-y-2">
            {bg.country && <FactRow label={t.country} value={bg.country} />}
            {bg.headquarters && (
              <FactRow label={t.headquarters} value={bg.headquarters} />
            )}
            {bg.founded && <FactRow label={t.founded} value={bg.founded} />}
            {bg.parent_organisation && (
              <FactRow label={t.parent} value={bg.parent_organisation} />
            )}
            {bg.industry && <FactRow label={t.industry} value={bg.industry} />}
            {bg.ticker && <FactRow label={t.ticker} value={bg.ticker} />}
            {bg.website && (
              <FactRow label={t.website} value={bg.website} href={bg.website} />
            )}
            {bg.opencorporates_id && (
              <FactRow
                label={t.opencorporates}
                value={bg.opencorporates_id}
                href={`https://opencorporates.com/companies/${bg.opencorporates_id}`}
              />
            )}
          </div>
        </div>

        {/* Wikipedia extract */}
        {bg.wikipedia_extract && (
          <div className="md:col-span-1">
            <h3 className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
              {t.extract}
            </h3>
            <p className="text-sm leading-relaxed text-[color:var(--color-text)]">
              {bg.wikipedia_extract}
            </p>
            {bg.wikipedia_url && (
              <a
                href={bg.wikipedia_url}
                target="_blank"
                rel="noreferrer"
                className="inline-block mt-2 text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
              >
                {t.wikipedia} ↗
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default OperatorBackgroundSection;
