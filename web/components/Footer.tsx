import { getDict, type Locale } from "@/lib/i18n";

export function Footer({ locale }: { locale: Locale }) {
  const t = getDict(locale);

  return (
    <footer className="border-t border-[color:var(--color-border)] mt-24">
      <div className="mx-auto max-w-6xl px-5 py-10 grid gap-10 md:grid-cols-2 text-sm">
        <div>
          <p className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight">
            krill-<span className="text-[color:var(--color-accent)]">watch</span>
          </p>
          <p className="text-[color:var(--color-text-muted)] mt-2 max-w-xs">{t.footer.tagline}</p>
        </div>
        <div>
          <h4 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
            {t.footer.sources}
          </h4>
          <ul className="space-y-1.5">
            <li>
              <a href="https://www.ccamlr.org/" target="_blank" rel="noreferrer">
                CCAMLR
              </a>
            </li>
            <li>
              <a href="https://globalfishingwatch.org/" target="_blank" rel="noreferrer">
                Global Fishing Watch
              </a>
            </li>
            <li>
              <a href="https://aisstream.io/" target="_blank" rel="noreferrer">
                AISStream.io
              </a>
            </li>
            <li>
              <a href="https://www.equasis.org/" target="_blank" rel="noreferrer">
                Equasis
              </a>
            </li>
            <li>
              <a href="https://github.com/breaching/krill-watch" target="_blank" rel="noreferrer">
                Source code (GPL-3)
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
