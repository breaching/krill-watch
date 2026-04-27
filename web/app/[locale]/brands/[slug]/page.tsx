import Link from "next/link";
import { notFound } from "next/navigation";
import { BRANDS, BRANDS_BY_SLUG } from "@/data/brands";
import { EXECUTIVES } from "@/data/executives";
import { StatusTag } from "@/components/StatusTag";
import { getDict, isLocale, localized, type Locale } from "@/lib/i18n";
import { flagEmoji } from "@/lib/utils";

export function generateStaticParams() {
  return BRANDS.flatMap((b) => [
    { locale: "fr", slug: b.slug },
    { locale: "en", slug: b.slug },
  ]);
}

export default async function BrandDetail({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed);
  const brand = BRANDS_BY_SLUG[slug];
  if (!brand) notFound();

  const execs = EXECUTIVES.filter((e) => brand.executiveIds?.includes(e.id) ?? false);
  const alternatives = (brand.alternatives ?? [])
    .map((s) => BRANDS_BY_SLUG[s])
    .filter(Boolean);

  return (
    <article className="px-5 py-16 max-w-4xl mx-auto">
      <Link
        href={`/${typed}/brands`}
        className="text-sm font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-accent)]"
      >
        {t.brandDetail.backLink}
      </Link>

      <header className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight">{brand.name}</h1>
          {brand.parent && (
            <p className="text-[color:var(--color-text-muted)] mt-1">{brand.parent}</p>
          )}
          <div className="flex items-center gap-2 mt-3 text-sm">
            {brand.countries.map((c) => (
              <span key={c} className="font-mono">
                {flagEmoji(c)} {c}
              </span>
            ))}
          </div>
        </div>
        <StatusTag status={brand.status} locale={typed} />
      </header>

      <section className="mt-10">
        <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
          {t.brandDetail.summary}
        </h2>
        <p className="text-lg leading-relaxed">{localized(brand.summary, typed)}</p>
      </section>

      {execs.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
            {t.brandDetail.executives}
          </h2>
          <ul className="space-y-3">
            {execs.map((e) => (
              <li key={e.id} className="card p-4">
                <p className="font-bold">{e.name}</p>
                <p className="text-sm text-[color:var(--color-text-muted)]">{e.title}</p>
                {e.publicQuote && (
                  <blockquote className="mt-3 text-sm border-l-2 border-[color:var(--color-accent)] pl-3 italic text-[color:var(--color-text-muted)]">
                    « {localized({ en: e.publicQuote.en, fr: e.publicQuote.fr }, typed)} »{" "}
                    <a
                      href={e.publicQuote.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="not-italic text-[color:var(--color-accent)]"
                    >
                      ↗
                    </a>
                  </blockquote>
                )}
                <div className="flex flex-wrap gap-2 mt-3">
                  {e.contactEmails.map((email) => (
                    <a
                      key={email}
                      href={`mailto:${email}`}
                      className="text-xs font-mono px-2 py-1 rounded-md border border-[color:var(--color-border)] hover:border-[color:var(--color-accent)] hover:text-[color:var(--color-accent)]"
                    >
                      ✉ {email}
                    </a>
                  ))}
                  {e.linkedin && (
                    <a
                      href={e.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-mono px-2 py-1 rounded-md border border-[color:var(--color-border)] hover:border-[color:var(--color-info)] hover:text-[color:var(--color-info)]"
                    >
                      LinkedIn
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(brand.status === "uses" || brand.status === "supplies") && (
        <section className="mt-10">
          <Link
            href={`/${typed}/act/compose?brand=${brand.slug}`}
            className="btn btn-primary text-base"
          >
            {t.brandDetail.contactCta} →
          </Link>
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
          {t.brandDetail.sources}
        </h2>
        <ul className="space-y-1.5 text-sm">
          {brand.sources.map((s, i) => (
            <li key={i}>
              <a
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="text-[color:var(--color-info)] hover:underline"
              >
                ↗ {s.name}
              </a>
            </li>
          ))}
        </ul>
      </section>

      {alternatives.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
            {t.brandDetail.alternatives}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {alternatives.map((alt) => (
              <Link
                key={alt.slug}
                href={`/${typed}/brands/${alt.slug}`}
                className="card p-4 hover:translate-y-[-2px] transition-transform"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">{alt.name}</p>
                  <StatusTag status={alt.status} locale={typed} />
                </div>
                <p className="text-sm text-[color:var(--color-text-muted)] mt-1 line-clamp-2">
                  {localized(alt.summary, typed)}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
