import {
  fetchVesselSanctions,
  type VesselSanctionsResponse,
} from "@/lib/krill-watch";
import type { Locale } from "@/lib/i18n";

const STRINGS = {
  fr: {
    heading: "Sanctions OpenSanctions",
    empty:
      "Aucune correspondance OpenSanctions au-dessus du seuil de confiance haute. La requête couvre OFAC SDN, EU consolidated, UK HMT, ONU, ITF FOC et les listes IUU des organes régionaux.",
    score: "score",
    matchedOn: "Correspondance sur",
    minScoreNote: "Seuil de confiance",
    poweredBy: "Données fournies par",
    field: {
      imoNumber: "IMO",
      name: "nom",
      name_alias: "alias",
    } as Record<string, string>,
  },
  en: {
    heading: "OpenSanctions matches",
    empty:
      "No OpenSanctions match above the high-confidence threshold. The query covers OFAC SDN, EU consolidated, UK HMT, UN, ITF FOC and the IUU lists from regional bodies.",
    score: "score",
    matchedOn: "Matched on",
    minScoreNote: "Confidence threshold",
    poweredBy: "Powered by",
    field: {
      imoNumber: "IMO",
      name: "name",
      name_alias: "alias",
    } as Record<string, string>,
  },
} as const;

const TOPIC_TONE: Record<string, string> = {
  sanction: "var(--color-danger)",
  "sanction.linked": "var(--color-warn)",
  crime: "var(--color-warn)",
  "crime.fin": "var(--color-warn)",
  "role.pep": "var(--color-info)",
  poi: "var(--color-info)",
};

function pickTopicTone(topics: string[]): string {
  for (const t of topics) {
    if (TOPIC_TONE[t]) return TOPIC_TONE[t];
  }
  return "var(--color-warn)";
}

function datasetLabel(dataset: string): string {
  // Authoritative-source short labels match what investigators expect to
  // see in dossier footnotes: "OFAC SDN", "EU FSF", "UN SC", "UK HMT".
  const map: Record<string, string> = {
    us_ofac_sdn: "OFAC SDN",
    eu_fsf: "EU FSF",
    eu_meas: "EU MEAS",
    gb_hmt_sanctions: "UK HMT",
    un_sc_sanctions: "UN SC",
    ccamlr_iuu: "CCAMLR-IUU",
    iccat_iuu: "ICCAT-IUU",
    iattc_iuu: "IATTC-IUU",
    neafc_iuu: "NEAFC-IUU",
    sprfmo_iuu: "SPRFMO-IUU",
    ch_seco_sanctions: "SECO",
    ofac_cmic: "OFAC CMIC",
    itf_foc: "ITF FOC",
  };
  return map[dataset] ?? dataset.replace(/^[a-z]{2}_/, "").toUpperCase();
}

// Server component - async fetch + SSR render. The Python backend caches
// each query for 24 h and the Next.js fetch caches for 6 h, so this section
// is essentially free to render on every vessel page hit.
//
// `prefetched` mirrors the same pattern as `OperatorBackgroundSection`:
// the parent page can launch this fetch alongside the others via
// Promise.all and pass the result in to skip a serial round-trip.
export async function SanctionsSection({
  slug,
  locale,
  prefetched,
}: {
  slug: string;
  locale: Locale;
  prefetched?: VesselSanctionsResponse | null;
}) {
  const data =
    prefetched !== undefined ? prefetched : await fetchVesselSanctions(slug);
  const t = STRINGS[locale];

  // Hide entirely when the OSINT API is unreachable rather than render an
  // empty box - a missing section is more honest than a "no data" claim
  // we can't actually back up because we couldn't query.
  if (!data) return null;

  return (
    <section className="mt-12">
      <div className="flex items-baseline justify-between gap-4 flex-wrap mb-4">
        <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] font-mono">
          {t.heading}
          {data.count > 0 && (
            <span className="ml-2 text-[color:var(--color-text-muted)]">
              ({data.count})
            </span>
          )}
        </h2>
        <p className="text-[0.7rem] font-mono text-[color:var(--color-text-muted)]">
          {t.minScoreNote} ≥ {data.min_score.toFixed(2)} · {t.poweredBy}{" "}
          <a
            href={data.provider_url}
            target="_blank"
            rel="noreferrer"
            className="text-[color:var(--color-accent)] hover:underline"
          >
            {data.provider} ↗
          </a>
        </p>
      </div>

      {data.count === 0 ? (
        <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed max-w-3xl">
          {t.empty}
        </p>
      ) : (
        <ul className="grid gap-3">
          {data.matches.map((m) => {
            const tone = pickTopicTone(m.topics);
            const fieldLabel = t.field[m.matched_field] ?? m.matched_field;
            return (
              <li key={m.entity_id}>
                <a
                  href={m.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="block card p-4 hover:translate-y-[-2px] transition-transform"
                  style={{
                    borderColor: `color-mix(in srgb, ${tone} 35%, var(--color-border))`,
                  }}
                >
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span
                      className="text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded"
                      style={{
                        color: tone,
                        background: `color-mix(in srgb, ${tone} 12%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${tone} 40%, transparent)`,
                      }}
                    >
                      {m.datasets.length > 0
                        ? datasetLabel(m.datasets[0])
                        : "OPENSANCTIONS"}
                    </span>
                    {m.datasets.slice(1, 3).map((d) => (
                      <span
                        key={d}
                        className="text-[0.65rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded text-[color:var(--color-text-muted)] border border-[color:var(--color-border)]"
                      >
                        {datasetLabel(d)}
                      </span>
                    ))}
                    <span className="ml-auto text-xs font-mono text-[color:var(--color-text-muted)]">
                      {t.score} {m.score.toFixed(2)}
                    </span>
                  </div>
                  <p className="font-bold mt-2 text-[color:var(--color-text)]">
                    {m.caption}
                  </p>
                  <p className="text-xs text-[color:var(--color-text-muted)] mt-1 font-mono">
                    {t.matchedOn} {fieldLabel}: {m.matched_value}
                  </p>
                  {m.topics.length > 0 && (
                    <p className="text-xs text-[color:var(--color-text-muted)] mt-1">
                      {m.topics.join(" · ")}
                    </p>
                  )}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default SanctionsSection;
