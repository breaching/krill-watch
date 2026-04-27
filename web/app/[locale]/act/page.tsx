import Link from "next/link";
import { notFound } from "next/navigation";
import { BRANDS } from "@/data/brands";
import { isLocale, getDict, type Locale } from "@/lib/i18n";

export default async function ActHub({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed);

  const targetable = BRANDS.filter(
    (b) => b.status === "uses" || b.status === "supplies",
  );

  return (
    <section className="px-5 py-16 max-w-4xl mx-auto">
      <h1 className="text-3xl md:text-5xl font-bold">{t.act.title}</h1>
      <p className="text-[color:var(--color-text-muted)] mt-3 max-w-2xl">{t.act.lead}</p>

      <div className="card p-5 mt-8 bg-[color:var(--color-warn)]/5 border-[color:var(--color-warn)]/30">
        <p className="font-bold text-[color:var(--color-warn)]">⚠ {t.act.warningTitle}</p>
        <p className="text-sm text-[color:var(--color-text-muted)] mt-2">{t.act.warningBody}</p>
      </div>

      <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mt-12 mb-4">
        {t.act.pickBrand}
      </h2>
      <ul className="grid sm:grid-cols-2 gap-3">
        {targetable.map((b) => (
          <li key={b.slug}>
            <Link
              href={`/${typed}/act/compose?brand=${b.slug}`}
              className="card p-4 flex items-center justify-between hover:translate-y-[-2px] transition-transform"
            >
              <div>
                <p className="font-bold">{b.name}</p>
                <p className="text-xs text-[color:var(--color-text-muted)]">
                  {b.parent ?? b.category}
                </p>
              </div>
              <span className="text-[color:var(--color-accent)] text-xl">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
