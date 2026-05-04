import Link from "next/link";
import { getDict, type Locale } from "@/lib/i18n";
import { HealthPill } from "@/components/HealthPill";
import { SupportCTA } from "@/components/SupportCTA";

export function Footer({ locale }: { locale: Locale }) {
  const t = getDict(locale);

  return (
    <footer className="border-t border-[color:var(--color-border)] mt-24">
      <div className="mx-auto max-w-6xl px-5 py-10 grid gap-10 md:grid-cols-4 text-sm">
        <div>
          <p className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight">
            krill-<span className="text-[color:var(--color-accent)]">watch</span>
          </p>
          <p className="text-[color:var(--color-text-muted)] mt-2 max-w-xs">{t.footer.tagline}</p>
        </div>
        <div>
          <h4 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
            {t.footer.project}
          </h4>
          <ul className="space-y-1.5">
            <li>
              <Link href={`/${locale}/about`}>{t.footer.about}</Link>
            </li>
            <li>
              <Link href={`/${locale}/vessels`}>{t.nav.vessels}</Link>
            </li>
            <li>
              <Link href={`/${locale}/live`}>
                {locale === "fr" ? "Tracker live" : "Live tracker"}
              </Link>
            </li>
            <li>
              <Link href={`/${locale}/transhipments`}>
                {locale === "fr" ? "Transbordements" : "Transhipments"}
              </Link>
            </li>
            <li>
              <Link href={`/${locale}/digest`}>
                {locale === "fr" ? "Digests hebdo" : "Weekly digests"}
              </Link>
            </li>
            <li>
              <Link href={`/${locale}/contribuer`}>
                {locale === "fr" ? "Contribuer" : "Contribute"}
              </Link>
            </li>
            <li>
              <a
                href="https://github.com/breaching/krill-watch"
                target="_blank"
                rel="noreferrer"
              >
                {t.home.secondarySource}
              </a>
            </li>
          </ul>
        </div>
        <div>
          <h4 className="text-xs uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
            {locale === "fr" ? "Campagnes" : "Campaigns"}
          </h4>
          <ul className="space-y-1.5">
            <li>
              <Link href={`/${locale}/campagnes/krill`}>
                {locale === "fr" ? "Krill antarctique" : "Antarctic krill"}
              </Link>
            </li>
            <li>
              <Link href={`/${locale}/campagnes/whaling`}>
                {locale === "fr" ? "Chasse à la baleine" : "Commercial whaling"}
              </Link>
            </li>
            <li>
              <Link href={`/${locale}/campagnes/galapagos`}>Galápagos</Link>
            </li>
            <li>
              <Link href={`/${locale}/campagnes/west-africa`}>
                {locale === "fr" ? "Afrique de l'Ouest" : "West Africa"}
              </Link>
            </li>
          </ul>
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
          </ul>
        </div>
      </div>
      <div className="border-t border-[color:var(--color-border)]">
        <div className="mx-auto max-w-6xl px-5 py-4 flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-3">
          <p className="text-xs text-[color:var(--color-text-muted)] max-w-2xl leading-relaxed">
            <span className="text-[color:var(--color-text-muted)]/80">
              {t.footer.disclaimer}
            </span>
            <br className="md:hidden" />
            <span className="md:ml-2">GPL-3 · {t.footer.rights}</span>
          </p>
          <div className="flex items-center gap-4 flex-shrink-0">
            <SupportCTA variant="minimal" locale={locale} />
            <HealthPill locale={locale} />
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-5 pb-4 flex flex-wrap gap-x-5 gap-y-1 text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
          <Link href={`/${locale}/privacy`} className="hover:text-[color:var(--color-text)]">
            {locale === "fr" ? "Confidentialité" : "Privacy"}
          </Link>
          <Link href={`/${locale}/terms`} className="hover:text-[color:var(--color-text)]">
            {locale === "fr" ? "Conditions" : "Terms"}
          </Link>
          <Link href={`/${locale}/legal`} className="hover:text-[color:var(--color-text)]">
            {locale === "fr" ? "Mentions légales" : "Legal notice"}
          </Link>
        </div>
      </div>
    </footer>
  );
}
