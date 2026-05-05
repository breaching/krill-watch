import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/lib/i18n";
import { apiBaseUrl } from "@/lib/krill-watch";

const STRINGS = {
  fr: {
    title: "Revue des transbordements",
    lead:
      "Détection multi-signaux des transbordements suspects dans la zone CCAMLR. Le scoreur (six signaux pondérés, calibration v0.4.2) tourne en continu et alimente les digests hebdomadaires.",
    summaryHeading: "État actuel",
    scannedLabel: "Rencontres scannées",
    flaggedLabel: "Signalées (FLAGGED)",
    criticalLabel: "Critiques",
    daysLabel: "fenêtre",
    daysSuffix: "jours",
    apiUnavailable:
      "Service OSINT hors ligne — les chiffres ci-dessous datent de la dernière revalidation.",
    seeLive: "→ Voir la cartographie live",
    seeDigest: "→ Lire les digests hebdomadaires",
    seeGitHub: "→ Code de calibration sur GitHub",
    aboutSignals: "Six signaux pondérés",
    signals: [
      "Reefer hors liste CM 10-09 autorisée",
      "Coupure AIS pendant la rencontre",
      "Liste IUU ou sanctions",
      "Hors zone de transbordement autorisée",
      "Pavillon de complaisance",
      "Durée > 6 h",
    ],
    thresholdsLabel: "Seuils",
    flagged: "FLAGGED ≥ 0.50",
    critical: "CRITICAL ≥ 0.75",
  },
  en: {
    title: "Transhipment review",
    lead:
      "Multi-signal detection of suspect at-sea transhipments in the CCAMLR Convention Area. The scorer (six weighted signals, calibration v0.4.2) runs continuously and feeds the weekly digests.",
    summaryHeading: "Current state",
    scannedLabel: "Encounters scanned",
    flaggedLabel: "FLAGGED",
    criticalLabel: "CRITICAL",
    daysLabel: "window",
    daysSuffix: "days",
    apiUnavailable:
      "OSINT service offline — figures below are from the last revalidation.",
    seeLive: "→ Open the live tracker",
    seeDigest: "→ Read the weekly digests",
    seeGitHub: "→ Calibration source on GitHub",
    aboutSignals: "Six weighted signals",
    signals: [
      "Reefer not on the CM 10-09 authorised list",
      "AIS gap during encounter",
      "IUU list or sanctions hit",
      "Outside authorised transhipment zone",
      "Flag of Convenience",
      "Duration > 6 h",
    ],
    thresholdsLabel: "Thresholds",
    flagged: "FLAGGED ≥ 0.50",
    critical: "CRITICAL ≥ 0.75",
  },
} as const;

type Summary = {
  counts: { scanned: number; flagged: number; critical: number };
  calibration_version: string;
};

type ApiResponse = {
  days: number;
  summary: Summary;
  thresholds: { flagged: number; critical: number };
};

export const revalidate = 300;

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
    description: t.lead.slice(0, 200),
    alternates: {
      canonical: `/${locale}/transhipments`,
      languages: {
        fr: "/fr/transhipments",
        en: "/en/transhipments",
      },
    },
    openGraph: {
      images: [{ url: "/api/og/default", width: 1200, height: 630, alt: "krill-watch" }],
    },
    twitter: { card: "summary_large_image", images: ["/api/og/default"] },
  };
}

async function fetchSummary(): Promise<ApiResponse | null> {
  const base = apiBaseUrl();
  if (!base) return null;
  try {
    const r = await fetch(`${base}/api/transhipments?days=30`, {
      next: { revalidate: 300, tags: ["transhipments-summary"] },
    });
    if (!r.ok) return null;
    return (await r.json()) as ApiResponse;
  } catch {
    return null;
  }
}

export default async function TranshipmentsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = STRINGS[typed];

  const data = await fetchSummary();

  return (
    <article className="px-5 py-12 max-w-4xl mx-auto">
      <header className="mb-10">
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mb-4">
          {t.title}
        </h1>
        <p className="text-lg text-[color:var(--color-text-muted)] leading-relaxed">
          {t.lead}
        </p>
      </header>

      <section className="rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-6 mb-8">
        <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-4 font-mono">
          {t.summaryHeading}
        </h2>
        {!data ? (
          <p className="text-sm text-[color:var(--color-text-muted)]">
            {t.apiUnavailable}
          </p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <p className="text-3xl font-bold tabular-nums">
                {data.summary.counts.scanned}
              </p>
              <p className="text-xs text-[color:var(--color-text-muted)] mt-1">
                {t.scannedLabel}
              </p>
            </div>
            <div>
              <p className="text-3xl font-bold tabular-nums text-[color:var(--color-warn)]">
                {data.summary.counts.flagged}
              </p>
              <p className="text-xs text-[color:var(--color-text-muted)] mt-1">
                {t.flaggedLabel}
              </p>
            </div>
            <div>
              <p className="text-3xl font-bold tabular-nums text-[color:var(--color-danger)]">
                {data.summary.counts.critical}
              </p>
              <p className="text-xs text-[color:var(--color-text-muted)] mt-1">
                {t.criticalLabel}
              </p>
            </div>
            <div>
              <p className="text-3xl font-bold tabular-nums">{data.days}</p>
              <p className="text-xs text-[color:var(--color-text-muted)] mt-1">
                {t.daysLabel} ({t.daysSuffix})
              </p>
            </div>
          </div>
        )}
        <p className="text-xs font-mono text-[color:var(--color-text-muted)] mt-5">
          calibration {data?.summary.calibration_version ?? "v0.4.2"} ·{" "}
          {t.thresholdsLabel}: {t.flagged} / {t.critical}
        </p>
      </section>

      <section className="mb-10">
        <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3 font-mono">
          {t.aboutSignals}
        </h2>
        <ol className="list-decimal pl-5 space-y-1 text-sm text-[color:var(--color-text)]">
          {t.signals.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>

      <nav className="flex flex-col sm:flex-row gap-3 text-sm font-mono uppercase tracking-wider">
        <Link
          href={`/${typed}/live`}
          className="px-4 py-3 rounded-lg border border-[color:var(--color-border)] hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]"
        >
          {t.seeLive}
        </Link>
        <Link
          href={`/${typed}/digest`}
          className="px-4 py-3 rounded-lg border border-[color:var(--color-border)] hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]"
        >
          {t.seeDigest}
        </Link>
        <a
          href="https://github.com/breaching/krill-watch/blob/main/calibration.md"
          target="_blank"
          rel="noreferrer"
          className="px-4 py-3 rounded-lg border border-[color:var(--color-border)] hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]"
        >
          {t.seeGitHub}
        </a>
      </nav>
    </article>
  );
}
