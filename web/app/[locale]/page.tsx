import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, getDict, type Locale } from "@/lib/i18n";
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

  return (
    <section className="px-5 pt-16 pb-24 md:pt-24 md:pb-32 max-w-4xl mx-auto">
      <p className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] border border-[color:var(--color-border)] rounded-full px-3 py-1">
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-accent)]" />
        {t.home.badge}
      </p>
      <h1 className="mt-6 text-4xl md:text-5xl font-bold leading-[1.1] max-w-3xl">
        {t.home.title}
      </h1>
      <p className="mt-6 text-lg text-[color:var(--color-text-muted)] max-w-2xl">
        {t.home.subtitle}
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link href={`/${typed}/vessels`} className="btn btn-primary">
          {t.home.ctaPrimary}
        </Link>
      </div>

      <LiveStatusBanner locale={typed} />

      <div className="mt-16 grid gap-6 md:grid-cols-2">
        <article className="card p-6">
          <h2 className="text-lg font-bold mb-2">{t.home.scopeHeading}</h2>
          <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed">
            {t.home.scopeBody}
          </p>
        </article>
        <article className="card p-6">
          <h2 className="text-lg font-bold mb-2">{t.home.disclaimerHeading}</h2>
          <p className="text-sm text-[color:var(--color-text-muted)] leading-relaxed">
            {t.home.disclaimerBody}
          </p>
        </article>
      </div>
    </section>
  );
}
