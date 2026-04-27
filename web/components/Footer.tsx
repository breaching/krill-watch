import Link from "next/link";
import { getDict, type Locale } from "@/lib/i18n";

export function Footer({ locale }: { locale: Locale }) {
  const t = getDict(locale);

  return (
    <footer className="border-t border-[color:var(--color-border)] mt-24">
      <div className="mx-auto max-w-6xl px-5 py-10 grid gap-10 md:grid-cols-3 text-sm">
        <div>
          <p className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight">
            krill-<span className="text-[color:var(--color-accent)]">free</span>
          </p>
          <p className="text-[color:var(--color-text-muted)] mt-2 max-w-xs">{t.footer.tagline}</p>
        </div>
        <div>
          <h4 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
            {t.footer.quickLinks}
          </h4>
          <ul className="space-y-1.5">
            <li>
              <Link href={`/${locale}/brands`}>{t.nav.brands}</Link>
            </li>
            <li>
              <Link href={`/${locale}/act`}>{t.nav.act}</Link>
            </li>
            <li>
              <Link href={`/${locale}/learn`}>{t.nav.learn}</Link>
            </li>
            <li>
              <Link href={`/${locale}/vessels`}>{t.nav.vessels}</Link>
            </li>
            <li>
              <Link href={`/${locale}/about`}>{t.nav.about}</Link>
            </li>
          </ul>
        </div>
        <div>
          <h4 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
            {t.footer.sources}
          </h4>
          <ul className="space-y-1.5">
            <li>
              <a
                href="https://www.paulwatsonfoundation.org/operation-krill-wars/"
                target="_blank"
                rel="noreferrer"
              >
                Captain Paul Watson Foundation
              </a>
            </li>
            <li>
              <a href="https://seashepherd.fr/" target="_blank" rel="noreferrer">
                Sea Shepherd France
              </a>
            </li>
            <li>
              <a
                href="https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/"
                target="_blank"
                rel="noreferrer"
              >
                Changing Markets — Krill, Baby, Krill
              </a>
            </li>
            <li>
              <a href="https://globalfishingwatch.org/" target="_blank" rel="noreferrer">
                Global Fishing Watch
              </a>
            </li>
            <li>
              <a href="https://www.asoc.org/" target="_blank" rel="noreferrer">
                ASOC
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[color:var(--color-border)]">
        <p className="mx-auto max-w-6xl px-5 py-4 text-xs text-[color:var(--color-text-muted)]">
          GPL-3 · {t.footer.rights}
        </p>
      </div>
    </footer>
  );
}
