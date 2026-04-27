import { notFound } from "next/navigation";
import { isLocale, getDict, type Locale } from "@/lib/i18n";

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
    <section className="px-5 py-16 max-w-3xl mx-auto">
      <h1 className="text-3xl md:text-5xl font-bold">{t.title}</h1>
      <p className="text-lg text-[color:var(--color-text-muted)] mt-4">{t.lead}</p>

      <div className="mt-10 space-y-8 text-base leading-relaxed">
        <p>{t.relationToCpwf}</p>
        <p>{t.builtBy}</p>
        <p>{t.sourcesNote}</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mt-10">
        <a
          href="https://github.com/dubusalexispro/krill-free"
          target="_blank"
          rel="noreferrer"
          className="card p-5 hover:translate-y-[-2px] transition-transform"
        >
          <p className="font-bold">{t.contributing} →</p>
          <p className="text-sm text-[color:var(--color-text-muted)] mt-1">github.com / krill-free</p>
        </a>
        <a
          href="https://www.gnu.org/licenses/gpl-3.0.html"
          target="_blank"
          rel="noreferrer"
          className="card p-5 hover:translate-y-[-2px] transition-transform"
        >
          <p className="font-bold">{t.license} →</p>
          <p className="text-sm text-[color:var(--color-text-muted)] mt-1">GPL-3.0</p>
        </a>
      </div>
    </section>
  );
}
