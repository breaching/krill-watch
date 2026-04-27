import Link from "next/link";
import { notFound } from "next/navigation";
import { VESSELS } from "@/data/vessels";
import { isLocale, getDict, localized, type Locale } from "@/lib/i18n";
import { flagEmoji } from "@/lib/utils";
import { LiveStatusBanner } from "@/components/LiveStatusBanner";
import { LiveMapEmbed } from "@/components/LiveMapEmbed";

function slugify(name: string): string {
  return name.toLowerCase().replace(/ /g, "_");
}

export default async function VesselsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed).vessels;

  return (
    <section className="px-5 py-16 max-w-5xl mx-auto">
      <h1 className="text-3xl md:text-5xl font-bold">{t.title}</h1>
      <p className="text-[color:var(--color-text-muted)] mt-3 max-w-3xl">{t.lead}</p>

      <LiveStatusBanner locale={typed} />

      <LiveMapEmbed locale={typed} />

      <h2 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mt-12 mb-4">
        {t.fleetHeading}
      </h2>
      <ul className="grid gap-3">
        {VESSELS.map((v) => {
          const isCpwf = v.flag === "CPWF";
          const card = (
            <div
              className={`card p-4 flex flex-wrap items-start gap-4 justify-between ${
                isCpwf
                  ? "border-[color:var(--color-cpwf)]/40"
                  : "hover:border-[color:var(--color-accent)]/50 hover:translate-y-[-1px] transition-all"
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg" aria-hidden>
                    {isCpwf ? "🦐" : flagEmoji(v.flag)}
                  </span>
                  <p className="font-bold">{v.name}</p>
                  <span className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
                    {v.flag}
                  </span>
                  {v.imo && (
                    <span className="text-xs font-mono text-[color:var(--color-text-muted)]">
                      IMO {v.imo}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[color:var(--color-text-muted)] mt-1">{v.operator}</p>
                <p className="text-sm mt-2 max-w-2xl">{localized(v.notes, typed)}</p>
              </div>
            </div>
          );
          return (
            <li key={v.name}>
              {isCpwf ? (
                card
              ) : (
                <Link
                  href={`/${typed}/vessels/${slugify(v.name)}`}
                  className="block"
                  aria-label={v.name}
                >
                  {card}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
