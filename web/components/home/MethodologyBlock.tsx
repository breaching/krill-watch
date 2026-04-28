import Link from "next/link";
import { type Locale, getDict } from "@/lib/i18n";

export function MethodologyBlock({ locale }: { locale: Locale }) {
  const t = getDict(locale).home;
  const steps = [t.methodCollect, t.methodDetect, t.methodPublish] as const;

  return (
    <section
      id="methodology"
      className="px-5 py-16 max-w-6xl mx-auto scroll-mt-24"
    >
      <h2 className="text-2xl md:text-3xl font-bold">{t.methodHeading}</h2>
      <p className="text-[color:var(--color-text-muted)] max-w-3xl mt-3 mb-8">
        {t.methodLead}
      </p>

      <ol className="grid gap-3 md:grid-cols-3 list-none">
        {steps.map((step, i) => (
          <li key={step.title} className="card card-static p-5">
            <div className="flex items-baseline gap-3">
              <span
                className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]"
                aria-hidden
              >
                0{i + 1}
              </span>
              <h3 className="text-base font-bold">{step.title}</h3>
            </div>
            <p className="mt-3 text-sm text-[color:var(--color-text-muted)] leading-relaxed">
              {step.body}
            </p>
          </li>
        ))}
      </ol>

      <div
        className="card card-static p-5 mt-6"
        style={{
          borderColor:
            "color-mix(in srgb, var(--color-warn) 30%, var(--color-border))",
          background:
            "color-mix(in srgb, var(--color-warn) 3%, transparent)",
        }}
      >
        <p
          className="text-xs font-mono uppercase tracking-wider mb-2"
          style={{ color: "var(--color-warn)" }}
        >
          {t.disclaimerHeading}
        </p>
        <p className="text-sm text-[color:var(--color-text)] leading-relaxed">
          {t.disclaimer}
        </p>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono uppercase tracking-wider">
        <Link
          href={`/${locale}/about`}
          className="text-[color:var(--color-accent)] hover:underline"
        >
          {t.aboutLink}
        </Link>
        <span className="text-[color:var(--color-text-muted)]">·</span>
        <a
          href="https://github.com/breaching/krill-watch/blob/main/INVESTIGATOR_PLAYBOOK.md"
          target="_blank"
          rel="noreferrer"
          className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
        >
          {t.secondaryPlaybook} →
        </a>
        <a
          href="https://github.com/breaching/krill-watch/blob/main/calibration.md"
          target="_blank"
          rel="noreferrer"
          className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
        >
          {t.secondaryCalibration} →
        </a>
        <a
          href="https://github.com/breaching/krill-watch"
          target="_blank"
          rel="noreferrer"
          className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
        >
          {t.secondarySource} →
        </a>
      </div>
    </section>
  );
}
