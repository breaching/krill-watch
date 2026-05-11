import Link from "next/link";
import { headers } from "next/headers";
import type { Metadata } from "next";

// Top-level 404 - fires when no [locale]/... route catches the URL.
// We pick the locale from the request pathname (set by middleware) so
// the page reads natively on /fr/blah-typo and /en/blah-typo alike.
//
// Brand-aligned with the rest of the site: orange accent, mono font for
// labels, clear next steps for an investigator who hit a stale link.

export async function generateMetadata(): Promise<Metadata> {
  const h = await headers();
  const path = h.get("x-pathname") ?? "";
  const isFr = !path.startsWith("/en");
  return {
    title: isFr
      ? "Page introuvable · krill-watch · krill-free"
      : "Page not found · krill-watch · krill-free",
    robots: { index: false, follow: true },
  };
}

export default async function NotFound() {
  const h = await headers();
  const path = h.get("x-pathname") ?? "";
  const isFr = !path.startsWith("/en");

  const t = isFr
    ? {
        kicker: "404",
        title: "Page introuvable",
        body:
          "Le lien que vous suivez ne pointe sur rien de connu. C'est peut-être une page d'incident archivée, un dossier de navire renommé, ou une faute de frappe.",
        whatToDo: "Que faire :",
        actions: [
          { label: "← Retour à l'accueil", href: "/fr" },
          { label: "Voir la flotte tracée", href: "/fr/vessels" },
          { label: "Voir le live tracker", href: "/fr/live" },
          { label: "Voir les campagnes", href: "/fr/campagnes" },
        ],
        report: "Si le lien est cassé, ",
        reportLink: "ouvrez une issue GitHub",
        reportTail: " pour qu'on le corrige.",
      }
    : {
        kicker: "404",
        title: "Page not found",
        body:
          "The link you followed doesn't point to anything we know about. It may be an archived incident page, a renamed vessel dossier, or a typo.",
        whatToDo: "What you can do:",
        actions: [
          { label: "← Back to home", href: "/en" },
          { label: "See the tracked fleet", href: "/en/vessels" },
          { label: "Open the live tracker", href: "/en/live" },
          { label: "See the campaigns", href: "/en/campagnes" },
        ],
        report: "If the link is broken, ",
        reportLink: "open a GitHub issue",
        reportTail: " so we can fix it.",
      };

  return (
    <main className="min-h-[70vh] flex items-center px-5 py-16">
      <div className="max-w-2xl">
        <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-accent)]">
          {t.kicker}
        </p>
        <h1 className="mt-3 text-4xl md:text-6xl font-bold tracking-tight">
          {t.title}
        </h1>
        <p className="mt-4 text-base md:text-lg text-[color:var(--color-text-muted)] leading-relaxed">
          {t.body}
        </p>

        <p className="mt-8 text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
          {t.whatToDo}
        </p>
        <ul className="mt-3 space-y-1.5">
          {t.actions.map((a) => (
            <li key={a.href}>
              <Link
                href={a.href}
                className="text-[color:var(--color-accent)] hover:underline"
              >
                {a.label}
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-10 text-sm text-[color:var(--color-text-muted)]">
          {t.report}
          <a
            href="https://github.com/breaching/krill-watch/issues"
            target="_blank"
            rel="noreferrer"
            className="text-[color:var(--color-accent)] hover:underline"
          >
            {t.reportLink}
          </a>
          {t.reportTail}
        </p>
      </div>
    </main>
  );
}
