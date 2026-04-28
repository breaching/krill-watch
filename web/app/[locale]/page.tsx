import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, getDict, type Locale } from "@/lib/i18n";
import { LiveStatusBanner } from "@/components/LiveStatusBanner";
import { ActiveAlertsStrip } from "@/components/home/ActiveAlertsStrip";
import { MissionStrip } from "@/components/home/MissionStrip";
import { MethodologyBlock } from "@/components/home/MethodologyBlock";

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
      <section className="px-5 pt-20 pb-12 md:pt-24 md:pb-16 max-w-6xl mx-auto">
        <p className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-[color:var(--color-accent)] border border-[color:var(--color-accent)]/40 rounded-full px-3 py-1">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-accent)] animate-pulse" />
          {t.home.badge}
        </p>
        <h1 className="mt-6 text-4xl md:text-6xl font-bold leading-[1.05] max-w-4xl">
          {t.home.title}{" "}
          <span className="text-[color:var(--color-accent)]">{t.home.titleAccent}</span>
        </h1>
        <p className="mt-6 text-lg text-[color:var(--color-text)] max-w-3xl">
          {t.home.heroLead}
        </p>
        <p className="mt-3 text-sm text-[color:var(--color-text-muted)] max-w-3xl">
          {t.home.heroSub}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href={`/${typed}/vessels`} className="btn btn-primary">
            {t.home.ctaPrimary}
          </Link>
          <a href="#methodology" className="btn btn-ghost">
            {t.home.ctaHowItWorks} ↓
          </a>
        </div>
        <LiveStatusBanner locale={typed} />
      </section>

      <ActiveAlertsStrip locale={typed} />
      <MissionStrip locale={typed} />
      <MethodologyBlock locale={typed} />
    </>
  );
}
