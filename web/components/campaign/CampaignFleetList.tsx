import Link from "next/link";
import { Flag } from "@/components/Flag";
import { SeverityBadge, type Severity } from "@/components/SeverityBadge";
import { getCampaignVessels, type CampaignSlug } from "@/lib/campaigns";
import { fetchVesselSummaries } from "@/lib/krill-watch";
import type { Locale } from "@/lib/i18n";

type Props = { slug: CampaignSlug; locale: Locale };

const HEADING = {
  fr: { title: "Flotte suivie", lead: "Cliquez sur un navire pour le détail." },
  en: { title: "Tracked fleet", lead: "Click any vessel for full detail." },
} as const;

const KNOWN_SEV = new Set(["CRITICAL", "SUSPICIOUS", "WATCH", "NORMAL"]);

function asSeverity(s: string): Severity {
  return KNOWN_SEV.has(s) ? (s as Severity) : "WATCH";
}

export async function CampaignFleetList({ slug, locale }: Props) {
  const all = await fetchVesselSummaries();
  const vessels = getCampaignVessels(slug, all);
  const t = HEADING[locale];

  return (
    <section className="px-5 py-16 max-w-6xl mx-auto">
      <h2 className="text-2xl md:text-3xl font-bold mb-1">{t.title}</h2>
      <p className="text-[color:var(--color-text-muted)] mb-6">{t.lead}</p>
      {vessels.length === 0 ? (
        <p className="text-[color:var(--color-text-muted)] text-sm">
          {locale === "fr"
            ? "Aucun navire actif pour cette campagne."
            : "No active vessel for this campaign."}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {vessels.map((v) => (
            <li key={v.slug}>
              <Link
                href={`/${locale}/vessels/${v.slug}`}
                className="block card p-4 hover:border-[color:var(--color-accent)] transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Flag code={v.flag} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold truncate">{v.name}</div>
                    <div className="text-[0.7rem] font-mono text-[color:var(--color-text-muted)] truncate">
                      {v.imo ? `IMO ${v.imo}` : v.mmsi ? `MMSI ${v.mmsi}` : "-"}
                    </div>
                  </div>
                  {v.severity ? (
                    <SeverityBadge severity={asSeverity(v.severity)} locale={locale} />
                  ) : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default CampaignFleetList;
