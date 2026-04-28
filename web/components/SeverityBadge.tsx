import { type Locale, getDict } from "@/lib/i18n";

export type Severity = "CRITICAL" | "SUSPICIOUS" | "WATCH" | "NORMAL";

type Props = {
  severity: Severity;
  locale: Locale;
  size?: "sm" | "md";
};

function pickClass(s: Severity): string {
  if (s === "CRITICAL") return "tag tag-danger";
  if (s === "SUSPICIOUS") return "tag tag-warn";
  if (s === "WATCH") return "tag tag-info";
  return "tag tag-good";
}

export function SeverityBadge({ severity, locale, size = "sm" }: Props) {
  const t = getDict(locale).severity;
  const labels = {
    CRITICAL: t.critical,
    SUSPICIOUS: t.suspicious,
    WATCH: t.watch,
    NORMAL: t.normal,
  } as const;
  const descs = {
    CRITICAL: t.criticalDesc,
    SUSPICIOUS: t.suspiciousDesc,
    WATCH: t.watchDesc,
    NORMAL: t.normalDesc,
  } as const;
  const sizing = size === "md" ? "text-[0.78rem]" : "text-[0.7rem]";
  return (
    <span className={`${pickClass(severity)} ${sizing}`} title={descs[severity]}>
      {labels[severity]}
    </span>
  );
}
