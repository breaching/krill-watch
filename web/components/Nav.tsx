import Link from "next/link";
import { type Locale, getDict } from "@/lib/i18n";

export function Nav({ locale }: { locale: Locale }) {
  const t = getDict(locale);
  const other: Locale = locale === "fr" ? "en" : "fr";

  const items = [
    {
      href: `/${locale}/live`,
      label: locale === "fr" ? "En direct" : "Live",
      badge: true,
    },
    { href: `/${locale}/vessels`, label: t.nav.vessels },
    {
      href: `/${locale}/campagnes`,
      label: locale === "fr" ? "Campagnes" : "Campaigns",
    },
    {
      href: `/${locale}/contribuer`,
      label: locale === "fr" ? "Contribuer" : "Contribute",
    },
    {
      href: `/${locale}/about`,
      label: locale === "fr" ? "À propos" : "About",
    },
  ];

  return (
    <header className="sticky top-0 z-30 backdrop-blur-md bg-[color:var(--color-bg)]/70 border-b border-[color:var(--color-border)]">
      <nav className="mx-auto max-w-6xl flex items-center justify-between px-5 py-3">
        <Link href={`/${locale}`} className="flex items-center gap-2 group">
          <KrillMark />
          <span className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight">
            krill-<span className="text-[color:var(--color-accent)]">watch</span>
          </span>
        </Link>
        <ul className="hidden md:flex items-center gap-6 text-sm text-[color:var(--color-text-muted)]">
          {items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="hover:text-[color:var(--color-text)] transition-colors inline-flex items-center gap-1.5"
              >
                {item.badge && (
                  <span
                    aria-hidden="true"
                    className="inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-good)] animate-pulse"
                  />
                )}
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-3">
          <Link
            href={`/${other}`}
            className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] border border-[color:var(--color-border)] rounded-md px-2 py-1"
          >
            {other}
          </Link>
          <a
            href="https://github.com/breaching/krill-watch"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] border border-[color:var(--color-border)] rounded-md px-2 py-1 hidden sm:inline-flex"
          >
            GitHub
          </a>
        </div>
      </nav>
      <div className="md:hidden flex overflow-x-auto gap-2 px-4 pb-2 scrollbar-none" aria-label="Navigation">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex-shrink-0 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded-full border border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-accent)]/60 hover:text-[color:var(--color-text)] transition-colors"
          >
            {item.badge && (
              <span
                aria-hidden="true"
                className="inline-block w-1.5 h-1.5 rounded-full bg-[color:var(--color-good)] animate-pulse"
              />
            )}
            {item.label}
          </Link>
        ))}
      </div>
    </header>
  );
}

function KrillMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      width="28"
      height="28"
      fill="none"
      className="krill-svg"
      aria-hidden="true"
    >
      <path
        d="M3 18 C 7 9, 16 9, 21 14 C 25 18, 22 24, 16 24 C 12 24, 9 22, 7 19 Z"
        fill="var(--color-accent)"
        opacity="0.95"
      />
      <circle cx="19" cy="15" r="1.4" fill="#06080d" />
      <path
        d="M21 14 L 28 9 M 22 17 L 29 16 M 21 20 L 28 23"
        stroke="var(--color-accent)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
