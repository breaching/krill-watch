import { notFound } from "next/navigation";
import { isLocale, getDict, type Locale } from "@/lib/i18n";

export default async function LearnPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typed: Locale = locale;
  const t = getDict(typed).learn;

  const sections = [
    { title: t.section1Title, body: t.section1Body, accent: "var(--color-good)" },
    { title: t.section2Title, body: t.section2Body, accent: "var(--color-warn)" },
    { title: t.section3Title, body: t.section3Body, accent: "var(--color-danger)" },
    { title: t.section4Title, body: t.section4Body, accent: "var(--color-info)" },
  ];

  return (
    <article className="px-5 py-16 max-w-3xl mx-auto">
      <h1 className="text-3xl md:text-5xl font-bold">{t.title}</h1>
      <p className="text-lg text-[color:var(--color-text-muted)] mt-4">{t.lead}</p>

      <div className="mt-12 space-y-12">
        {sections.map((s, i) => (
          <section
            key={i}
            className="border-l-2 pl-5 md:pl-8"
            style={{ borderColor: s.accent }}
          >
            <p
              className="font-mono text-xs uppercase tracking-wider mb-2"
              style={{ color: s.accent }}
            >
              {String(i + 1).padStart(2, "0")}
            </p>
            <h2 className="text-2xl md:text-3xl font-bold mb-3">{s.title}</h2>
            <p className="text-base md:text-lg leading-relaxed text-[color:var(--color-text-muted)]">
              {s.body}
            </p>
          </section>
        ))}
      </div>

      <section className="mt-16 card p-6">
        <h3 className="text-sm uppercase tracking-wider text-[color:var(--color-text-muted)] mb-3">
          {t.sourcesTitle}
        </h3>
        <ul className="space-y-2 text-sm">
          <li>
            <a
              href="https://changingmarkets.org/report/krill-baby-krill-the-corporations-profiting-from-plundering-antarctica/"
              target="_blank"
              rel="noreferrer"
              className="text-[color:var(--color-info)] hover:underline"
            >
              ↗ Changing Markets — Krill, Baby, Krill (rapport complet)
            </a>
          </li>
          <li>
            <a
              href="https://news.mongabay.com/2025/11/antarctic-conservation-summit-closes-with-stalemate-on-mpas-krill-fishing-rules/"
              target="_blank"
              rel="noreferrer"
              className="text-[color:var(--color-info)] hover:underline"
            >
              ↗ Mongabay — CCAMLR-44 stalemate (nov 2025)
            </a>
          </li>
          <li>
            <a
              href="https://pulitzercenter.org/stories/krill-catastrophe-crucial-antarctic-creature-doomed-geopolitics-and-overfishing"
              target="_blank"
              rel="noreferrer"
              className="text-[color:var(--color-info)] hover:underline"
            >
              ↗ Pulitzer Center — Krill catastrophe
            </a>
          </li>
          <li>
            <a
              href="https://www.greenpeace.org/international/story/7070/license-to-krill/"
              target="_blank"
              rel="noreferrer"
              className="text-[color:var(--color-info)] hover:underline"
            >
              ↗ Greenpeace — License to Krill
            </a>
          </li>
          <li>
            <a
              href="https://www.paulwatsonfoundation.org/operation-krill-wars/"
              target="_blank"
              rel="noreferrer"
              className="text-[color:var(--color-info)] hover:underline"
            >
              ↗ CPWF — Operation Krill Wars
            </a>
          </li>
        </ul>
      </section>
    </article>
  );
}
