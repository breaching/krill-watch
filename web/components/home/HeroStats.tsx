import Link from "next/link";
import type { Locale } from "@/lib/i18n";

type Props = {
  locale: Locale;
  totalCritical: number;
  totalSuspicious: number;
  totalWatch: number;
};

const LABELS = {
  fr: {
    critical: "CRITIQUES",
    suspicious: "SUSPECTES",
    watch: "SURVEILLÉES",
  },
  en: {
    critical: "CRITICAL",
    suspicious: "SUSPICIOUS",
    watch: "ON WATCH",
  },
} as const;

export function HeroStats({
  locale,
  totalCritical,
  totalSuspicious,
  totalWatch,
}: Props) {
  const labels = LABELS[locale];
  const items: Array<{
    n: number;
    label: string;
    bucket: string;
    color: string;
  }> = [
    { n: totalCritical, label: labels.critical, bucket: "critical", color: "var(--color-danger)" },
    { n: totalSuspicious, label: labels.suspicious, bucket: "suspicious", color: "var(--color-warn)" },
    { n: totalWatch, label: labels.watch, bucket: "watch", color: "#c084fc" },
  ];

  return (
    <ul
      className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-mono uppercase tracking-wider"
      style={{ color: "var(--color-text-muted)" }}
    >
      {items.map((it, idx) => (
        <li key={it.bucket} className="inline-flex items-baseline gap-1.5">
          <Link
            href={`/${locale}/live?bucket=${it.bucket}`}
            className="inline-flex items-baseline gap-1.5 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] rounded-sm"
          >
            <span
              className="text-base font-bold"
              style={{ color: it.color }}
            >
              {it.n}
            </span>
            <span>{it.label}</span>
          </Link>
          {idx < items.length - 1 ? (
            <span aria-hidden="true" className="opacity-50">
              ·
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export default HeroStats;
