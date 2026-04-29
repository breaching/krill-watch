import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/lib/i18n";
import {
  fetchDigest,
  fetchDigestList,
  isoWeekRange,
  scrubDigestHtml,
} from "@/lib/digests";

export const revalidate = 3600;
export const dynamicParams = true;

const STRINGS = {
  fr: {
    backLink: "← Retour à l'index des digests",
    notFound: "Digest introuvable",
    headline: "Digest hebdo",
    generated: "Généré le",
  },
  en: {
    backLink: "← Back to digest index",
    notFound: "Digest not found",
    headline: "Weekly digest",
    generated: "Generated on",
  },
} as const;

type RouteParams = { locale: string; isoweek: string };

export async function generateStaticParams() {
  const list = await fetchDigestList(50);
  return list.flatMap((d) =>
    (["fr", "en"] as const).map((locale) => ({
      locale,
      isoweek: d.isoweek,
    })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<RouteParams>;
}): Promise<Metadata> {
  const { locale, isoweek } = await params;
  if (!isLocale(locale)) return {};
  const t = STRINGS[locale];
  return {
    title: `${t.headline} · ${isoweek} · krill-watch`,
    alternates: {
      canonical: `/${locale}/digest/${isoweek}`,
      languages: {
        fr: `/fr/digest/${isoweek}`,
        en: `/en/digest/${isoweek}`,
      },
    },
  };
}

export default async function DigestDetailPage({
  params,
}: {
  params: Promise<RouteParams>;
}) {
  const { locale, isoweek } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = STRINGS[typed];
  const digest = await fetchDigest(isoweek);
  if (!digest) notFound();

  const range = isoWeekRange(digest.isoweek, typed);
  const generatedDate = digest.generatedAt.slice(0, 10);
  const safeHtml = scrubDigestHtml(digest.html);

  return (
    <article className="px-5 py-12 max-w-4xl mx-auto">
      <Link
        href={`/${typed}/digest`}
        className="text-sm font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-accent)]"
      >
        {t.backLink}
      </Link>

      <header className="mt-6 mb-8">
        <div className="text-xs font-mono uppercase tracking-[0.2em] text-[color:var(--color-text-muted)]">
          {t.headline} · {digest.isoweek}{" "}
          <span className="normal-case tracking-normal">({range})</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight mt-2">
          {t.headline} {digest.isoweek}
        </h1>
        <p className="text-sm text-[color:var(--color-text-muted)] mt-2">
          {t.generated} {generatedDate}
        </p>
      </header>

      <div
        className="digest-body prose prose-invert max-w-none rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-6"
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    </article>
  );
}
