import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, getDict, localized, type Locale } from "@/lib/i18n";
import { HEADLINE_STATS } from "@/data/stats";
import { TIMELINE } from "@/data/timeline";
import { BRANDS } from "@/data/brands";
import { BrandCard } from "@/components/BrandCard";
import { LiveStatusBanner } from "@/components/LiveStatusBanner";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed);

  const featuredBrands = [
    "aker-biomarine",
    "megared",
    "kirkland-krill-oil",
    "carrefour",
    "holland-barrett",
    "mowi",
  ]
    .map((s) => BRANDS.find((b) => b.slug === s))
    .filter((b): b is (typeof BRANDS)[number] => Boolean(b));

  return (
    <>
      {/* HERO */}
      <section className="px-5 pt-16 pb-24 md:pt-24 md:pb-32 max-w-6xl mx-auto">
        <p className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-[color:var(--color-accent)] border border-[color:var(--color-accent)]/40 rounded-full px-3 py-1">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-accent)] animate-pulse" />
          {t.home.badge}
        </p>
        <h1 className="mt-6 text-4xl md:text-6xl font-bold leading-[1.05] max-w-4xl">
          {t.home.title}
          <br />
          <span className="text-[color:var(--color-accent)]">{t.home.titleAccent}</span>
        </h1>
        <p className="mt-6 text-lg text-[color:var(--color-text-muted)] max-w-2xl">
          {t.home.subtitle}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href={`/${typed}/brands`} className="btn btn-primary">
            {t.home.ctaPrimary}
          </Link>
          <Link href={`/${typed}/act`} className="btn btn-ghost">
            {t.home.ctaSecondary} →
          </Link>
        </div>
        <LiveStatusBanner locale={typed} />
      </section>

      {/* STATS */}
      <section className="px-5 pb-24 max-w-6xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold mb-8">{t.home.statsHeading}</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {HEADLINE_STATS.map((stat) => (
            <article key={stat.id} className="card p-6 flex flex-col gap-3">
              <p className="font-[family-name:var(--font-display)] text-4xl font-bold text-[color:var(--color-accent)] leading-none">
                {stat.value}
              </p>
              <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed">
                {localized(stat.label, typed)}
              </p>
              <a
                href={stat.source.url}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-accent)] mt-auto pt-2 border-t border-[color:var(--color-border)]"
              >
                {t.common.source} · {stat.source.name}
              </a>
            </article>
          ))}
        </div>
      </section>

      {/* TIMELINE PREVIEW */}
      <section className="px-5 pb-24 max-w-6xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold mb-2">{t.home.timelineHeading}</h2>
        <p className="text-[color:var(--color-text-muted)] mb-8 max-w-2xl">
          {t.home.timelineLead}
        </p>
        <ol className="relative border-l border-[color:var(--color-border)] pl-6 space-y-6">
          {TIMELINE.slice(0, 4).map((event) => (
            <li key={event.date}>
              <span
                className="absolute -left-[5px] mt-2 w-2.5 h-2.5 rounded-full"
                style={{
                  background:
                    event.kind === "win"
                      ? "var(--color-good)"
                      : event.kind === "campaign"
                        ? "var(--color-accent)"
                        : event.kind === "policy"
                          ? "var(--color-warn)"
                          : event.kind === "industry"
                            ? "var(--color-danger)"
                            : "var(--color-info)",
                }}
              />
              <time className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
                {event.date}
              </time>
              <h3 className="text-lg font-bold mt-1">{localized(event.title, typed)}</h3>
              <p className="text-sm text-[color:var(--color-text-muted)] mt-1 max-w-3xl">
                {localized(event.body, typed)}
              </p>
              <a
                href={event.source.url}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-accent)]/80 hover:text-[color:var(--color-accent)] mt-2 inline-block"
              >
                {event.source.name} →
              </a>
            </li>
          ))}
        </ol>
        {TIMELINE.length > 4 && (
          <Link
            href={`/${typed}/learn`}
            className="inline-block mt-6 text-sm font-mono uppercase tracking-wider text-[color:var(--color-accent)]/80 hover:text-[color:var(--color-accent)]"
          >
            {locale === "fr"
              ? `Voir les ${TIMELINE.length - 4} autres événements →`
              : `See ${TIMELINE.length - 4} more events →`}
          </Link>
        )}
      </section>

      {/* ACT CARDS */}
      <section className="px-5 pb-24 max-w-6xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold mb-2">{t.home.actHeading}</h2>
        <p className="text-[color:var(--color-text-muted)] mb-8 max-w-3xl">{t.home.actLead}</p>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            [t.home.actCard1Title, t.home.actCard1Body, `/${typed}/brands`],
            [t.home.actCard2Title, t.home.actCard2Body, `/${typed}/act`],
            [t.home.actCard3Title, t.home.actCard3Body, `/${typed}/learn`],
          ].map(([title, body, href]) => (
            <Link
              key={href}
              href={href}
              className="card p-6 flex flex-col gap-3 hover:translate-y-[-2px] transition-transform"
            >
              <h3 className="text-lg font-bold">{title}</h3>
              <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed">
                {body}
              </p>
              <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-accent)] mt-auto pt-2">
                →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* FEATURED BRANDS */}
      <section className="px-5 pb-24 max-w-6xl mx-auto">
        <div className="flex items-end justify-between mb-8 gap-4 flex-wrap">
          <h2 className="text-2xl md:text-3xl font-bold">{t.brands.title}</h2>
          <Link
            href={`/${typed}/brands`}
            className="text-sm font-mono uppercase tracking-wider text-[color:var(--color-accent)]"
          >
            {t.common.learnMore} →
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featuredBrands.map((b) => (
            <BrandCard key={b.slug} brand={b} locale={typed} />
          ))}
        </div>
      </section>
    </>
  );
}
