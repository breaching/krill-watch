import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/lib/i18n";
import { CAMPAIGNS, CAMPAIGN_SLUGS } from "@/lib/campaigns";

export const revalidate = 600;

const STRINGS = {
  fr: {
    title: "Quatre campagnes suivies",
    lead: "Les hubs OSINT par campagne — preuves, flotte, calendrier, sources.",
    krill: { tag: "CCAMLR", title: "Krill antarctique" },
    whaling: { tag: "IWC", title: "Chasse à la baleine" },
    galapagos: { tag: "INN", title: "Galápagos" },
    "west-africa": { tag: "INN", title: "Afrique de l'Ouest" },
    open: "Ouvrir le hub →",
  },
  en: {
    title: "Four campaigns tracked",
    lead: "OSINT hubs per campaign — evidence, fleet, calendar, sources.",
    krill: { tag: "CCAMLR", title: "Antarctic krill" },
    whaling: { tag: "IWC", title: "Commercial whaling" },
    galapagos: { tag: "IUU", title: "Galápagos" },
    "west-africa": { tag: "IUU", title: "West Africa" },
    open: "Open hub →",
  },
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = STRINGS[locale];
  return {
    title: `${t.title} · krill-watch`,
    description: t.lead,
    alternates: {
      canonical: `/${locale}/campagnes`,
      languages: { fr: "/fr/campagnes", en: "/en/campagnes" },
    },
    openGraph: {
      title: `${t.title} · krill-watch`,
      description: t.lead,
      images: [{ url: "/api/og/campaign/krill", width: 1200, height: 630, alt: "krill-watch campaigns" }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${t.title} · krill-watch`,
      description: t.lead,
      images: ["/api/og/campaign/krill"],
    },
  };
}

export default async function CampaignsIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = STRINGS[typed];

  return (
    <section className="px-5 py-20 max-w-6xl mx-auto">
      <h1 className="text-4xl md:text-5xl font-bold leading-[1.05] mb-3">{t.title}</h1>
      <p className="text-[color:var(--color-text-muted)] max-w-3xl mb-10">{t.lead}</p>
      <ul className="grid gap-4 md:grid-cols-2">
        {CAMPAIGN_SLUGS.map((slug) => {
          const c = CAMPAIGNS[slug];
          const meta = t[slug];
          return (
            <li key={slug}>
              <Link
                href={`/${typed}/campagnes/${slug}`}
                className="block rounded-xl border border-[color:var(--color-border)] hover:border-[color:var(--color-accent)] p-6 transition-colors"
                style={{ background: c.bgGradient }}
              >
                <p
                  className="text-[0.65rem] font-mono uppercase tracking-[0.16em] mb-2"
                  style={{ color: c.primaryColor }}
                >
                  {meta.tag}
                </p>
                <h2 className="text-2xl font-bold mb-3">{meta.title}</h2>
                <span
                  className="inline-flex items-center gap-1 text-xs font-mono uppercase tracking-wider"
                  style={{ color: c.primaryColor }}
                >
                  {t.open}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
