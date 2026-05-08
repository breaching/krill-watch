import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getDict, type Locale } from "@/lib/i18n";
import { AboutSection } from "@/components/about/AboutSection";
import { GLOSSARY, GLOSSARY_ORDER, glossaryAnchor } from "@/lib/glossary";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDict(locale).about;
  return {
    title: `${t.pageTitle} · krill-watch`,
    description: t.pageLead,
    alternates: {
      canonical: `/${locale}/about`,
      languages: { fr: "/fr/about", en: "/en/about" },
    },
    openGraph: {
      title: `${t.pageTitle} · krill-watch`,
      description: t.pageLead,
      images: [{ url: "/api/og/default", width: 1200, height: 630, alt: "krill-watch" }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${t.pageTitle} · krill-watch`,
      description: t.pageLead,
      images: ["/api/og/default"],
    },
  };
}

export default async function AboutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed).about;

  return (
    <article className="px-5 pt-20 pb-24 max-w-4xl mx-auto">
      <Link
        href={`/${typed}`}
        className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
      >
        {t.backHome}
      </Link>
      <h1 className="mt-6 text-4xl md:text-5xl font-bold leading-[1.1] max-w-3xl">
        {t.pageTitle}
      </h1>
      <p className="mt-4 text-lg text-[color:var(--color-text-muted)] max-w-3xl">
        {t.pageLead}
      </p>

      <div className="mt-12">
        <AboutSection id="why" heading={t.whyHeading}>
          <p className="text-[color:var(--color-text)] leading-relaxed max-w-3xl">
            {t.whyBody}
          </p>
          <p className="mt-4 text-sm text-[color:var(--color-text-muted)]">
            <a
              href="https://www.paulwatsonfoundation.org/"
              target="_blank"
              rel="noreferrer"
              className="text-[color:var(--color-accent)] hover:underline"
            >
              paulwatsonfoundation.org →
            </a>
          </p>
        </AboutSection>

        <AboutSection
          id="stakes"
          heading={t.stakesHeading}
          lead={t.stakesLead}
        >
          <ul className="grid gap-3 md:grid-cols-2">
            <StakeCard title={t.stakeKrill.title} body={t.stakeKrill.body} tone="var(--color-accent)" />
            <StakeCard title={t.stakeWhaling.title} body={t.stakeWhaling.body} tone="var(--color-danger)" />
            <StakeCard title={t.stakeIuuGalapagos.title} body={t.stakeIuuGalapagos.body} tone="var(--color-warn)" />
            <StakeCard title={t.stakeIuuWestAfrica.title} body={t.stakeIuuWestAfrica.body} tone="var(--color-warn)" />
          </ul>
        </AboutSection>

        <AboutSection
          id="what"
          heading={t.whatHeading}
          lead={t.whatLead}
        >
          <ol className="grid gap-3 md:grid-cols-3 list-none">
            {[
              getDict(typed).home.methodCollect,
              getDict(typed).home.methodDetect,
              getDict(typed).home.methodPublish,
            ].map((step, i) => (
              <li key={step.title} className="card card-static p-5">
                <div className="flex items-baseline gap-3">
                  <span
                    className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]"
                    aria-hidden
                  >
                    0{i + 1}
                  </span>
                  <h3 className="text-base font-bold">{step.title}</h3>
                </div>
                <p className="mt-3 text-sm text-[color:var(--color-text-muted)] leading-relaxed">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </AboutSection>

        <AboutSection
          id="sources"
          heading={t.sourcesHeading}
          lead={t.sourcesLead}
        >
          <ul className="grid gap-2 md:grid-cols-2 text-sm">
            <SourceItem name="CCAMLR" url="https://www.ccamlr.org/" />
            <SourceItem name="Global Fishing Watch" url="https://globalfishingwatch.org/" />
            <SourceItem name="AISStream.io" url="https://aisstream.io/" />
            <SourceItem name="Equasis" url="https://www.equasis.org/" />
            <SourceItem
              name={typed === "fr" ? "Manuel d'enquête" : "Investigator playbook"}
              url="https://github.com/breaching/krill-watch/blob/main/INVESTIGATOR_PLAYBOOK.md"
            />
            <SourceItem
              name={typed === "fr" ? "Calibration du score" : "Score calibration"}
              url="https://github.com/breaching/krill-watch/blob/main/calibration.md"
            />
          </ul>
        </AboutSection>

        <AboutSection id="limits" heading={t.limitsHeading}>
          <p
            className="card card-static p-5 text-[color:var(--color-text)] leading-relaxed max-w-3xl"
            style={{
              borderColor:
                "color-mix(in srgb, var(--color-warn) 30%, var(--color-border))",
              background:
                "color-mix(in srgb, var(--color-warn) 3%, transparent)",
            }}
          >
            {t.limitsBody}
          </p>
        </AboutSection>

        <AboutSection
          id="glossary"
          heading={t.glossaryHeading}
          lead={t.glossaryLead}
        >
          <dl className="grid gap-x-8 gap-y-5 md:grid-cols-2">
            {GLOSSARY_ORDER.map((term) => {
              const entry = GLOSSARY[term];
              return (
                <div
                  key={term}
                  id={glossaryAnchor(term)}
                  className="scroll-mt-24"
                >
                  <dt>
                    <span className="font-mono text-sm uppercase tracking-wider text-[color:var(--color-accent)]">
                      {term}
                    </span>
                    <span className="text-[color:var(--color-text-muted)] text-sm ml-2">
                      {entry.expansion[typed]}
                    </span>
                  </dt>
                  <dd className="mt-1 text-sm text-[color:var(--color-text)] leading-relaxed">
                    {entry.definition[typed]}
                  </dd>
                </div>
              );
            })}
          </dl>
        </AboutSection>
      </div>
    </article>
  );
}

function StakeCard({
  title,
  body,
  tone,
}: {
  title: string;
  body: string;
  tone: string;
}) {
  return (
    <li
      className="card card-static p-5"
      style={{
        borderColor: `color-mix(in srgb, ${tone} 25%, var(--color-border))`,
      }}
    >
      <h3
        className="text-xs font-mono uppercase tracking-wider mb-3"
        style={{ color: tone }}
      >
        {title}
      </h3>
      <p className="text-sm text-[color:var(--color-text)] leading-relaxed">
        {body}
      </p>
    </li>
  );
}

function SourceItem({ name, url }: { name: string; url: string }) {
  return (
    <li>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="text-[color:var(--color-text)] hover:text-[color:var(--color-accent)]"
      >
        {name} →
      </a>
    </li>
  );
}
