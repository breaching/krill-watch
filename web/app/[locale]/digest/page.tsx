import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/lib/i18n";
import {
  fetchDigestList,
  formatBytes,
  isoWeekRange,
} from "@/lib/digests";

export const revalidate = 600;

const STRINGS = {
  fr: {
    title: "Digests hebdo",
    lead: "Synthèses hebdomadaires des transbordements suspects, générées chaque semaine par le pipeline de revue. Toutes les semaines sont stables et reproductibles depuis le code.",
    empty:
      "Aucun digest disponible pour l'instant. Les premières publications hebdomadaires seront listées ici.",
    sizeLabel: "Taille",
    generatedLabel: "Généré le",
  },
  en: {
    title: "Weekly digests",
    lead: "Weekly summaries of suspected transhipments, generated each week by the review pipeline. Every week is stable and reproducible from code.",
    empty:
      "No digest available yet. The first weekly publications will appear here.",
    sizeLabel: "Size",
    generatedLabel: "Generated on",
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
      canonical: `/${locale}/digest`,
      languages: {
        fr: "/fr/digest",
        en: "/en/digest",
      },
    },
    openGraph: {
      images: [{ url: "/api/og/default", width: 1200, height: 630, alt: "krill-watch" }],
    },
    twitter: { card: "summary_large_image", images: ["/api/og/default"] },
  };
}

export default async function DigestIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = STRINGS[typed];
  const digests = await fetchDigestList(50);

  return (
    <article className="px-5 py-12 max-w-3xl mx-auto">
      <header className="mb-10">
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mb-4">
          {t.title}
        </h1>
        <p className="text-lg text-[color:var(--color-text-muted)] leading-relaxed">
          {t.lead}
        </p>
      </header>

      {digests.length === 0 ? (
        <p className="rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-6 text-sm text-[color:var(--color-text-muted)]">
          {t.empty}
        </p>
      ) : (
        <ul className="space-y-3">
          {digests.map((d) => {
            const range = isoWeekRange(d.isoweek, typed);
            const date = d.generatedAt.slice(0, 10);
            return (
              <li key={d.isoweek}>
                <Link
                  href={`/${typed}/digest/${d.isoweek}`}
                  className="group flex items-center justify-between gap-4 rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-5 py-4 hover:border-[color:var(--color-accent)]"
                >
                  <div>
                    <div className="font-mono text-sm uppercase tracking-wider">
                      {d.isoweek}
                      <span className="text-[color:var(--color-text-muted)] ml-2 normal-case tracking-normal">
                        ({range})
                      </span>
                    </div>
                    <div className="text-xs text-[color:var(--color-text-muted)] mt-1">
                      {t.generatedLabel} {date} · {t.sizeLabel} {formatBytes(d.size)}
                    </div>
                  </div>
                  <span
                    aria-hidden
                    className="text-[color:var(--color-text-muted)] group-hover:text-[color:var(--color-accent)] transition-colors"
                  >
                    →
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
