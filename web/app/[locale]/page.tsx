import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, getDict, type Locale } from "@/lib/i18n";
import { LiveStatusBanner } from "@/components/LiveStatusBanner";
import { watchUrl } from "@/lib/krill-watch";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed);

  return (
    <>
      <section className="px-5 pt-16 pb-20 md:pt-24 md:pb-24 max-w-6xl mx-auto">
        <p className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-[color:var(--color-accent)] border border-[color:var(--color-accent)]/40 rounded-full px-3 py-1">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-accent)] animate-pulse" />
          {t.home.badge}
        </p>
        <h1 className="mt-6 text-4xl md:text-6xl font-bold leading-[1.05] max-w-4xl">
          {t.home.title}{" "}
          <span className="text-[color:var(--color-accent)]">{t.home.titleAccent}</span>
        </h1>
        <p className="mt-6 text-lg text-[color:var(--color-text-muted)] max-w-3xl">
          {t.home.subtitle}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href={`/${typed}/vessels`} className="btn btn-primary">
            {t.home.ctaPrimary}
          </Link>
          <a
            href="https://github.com/breaching/krill-watch"
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost"
          >
            {t.home.ctaSecondary} →
          </a>
        </div>
        <LiveStatusBanner locale={typed} />
      </section>

      <section className="px-5 pb-24 max-w-6xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold mb-3">{t.home.aboutHeading}</h2>
        <p className="text-[color:var(--color-text-muted)] max-w-3xl leading-relaxed">
          {t.home.aboutBody}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={watchUrl()}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
          >
            krill-watch API →
          </a>
          <a
            href="https://github.com/breaching/krill-watch/blob/main/INVESTIGATOR_PLAYBOOK.md"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
          >
            Investigator playbook →
          </a>
          <a
            href="https://github.com/breaching/krill-watch/blob/main/calibration.md"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
          >
            Calibration record →
          </a>
        </div>
      </section>
    </>
  );
}
