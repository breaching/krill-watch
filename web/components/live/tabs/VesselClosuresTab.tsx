"use client";

import * as React from "react";
import { Card } from "@/components/ui";

export type VesselClosure = {
  id?: string;
  subarea: string;
  title: string;
  summary: string;
  start_date: string;
  end_date?: string | null;
  status: "ACTIVE" | "CLOSED_PAST" | "PROJECTED" | string;
  source_urls?: string[];
};

type Props = {
  closures: VesselClosure[];
  locale: "fr" | "en";
};

const LABELS = {
  fr: {
    empty: "Aucune fermeture CCAMLR pertinente pour ce navire.",
    open: "ouvert",
    sources: "Sources",
    activeDot: "Active aujourd'hui",
  },
  en: {
    empty: "No relevant CCAMLR closure for this vessel.",
    open: "open",
    sources: "Sources",
    activeDot: "Active today",
  },
} as const;

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function statusColor(status: string): string {
  const u = status.toUpperCase();
  if (u === "ACTIVE") return "var(--color-danger)";
  if (u === "CLOSED_PAST") return "var(--color-warn)";
  if (u === "PROJECTED") return "var(--color-info)";
  return "var(--color-text-muted)";
}

function isActiveToday(c: VesselClosure): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (c.status === "PROJECTED") return false;
  if (c.start_date > today) return false;
  if (c.end_date && c.end_date < today) return false;
  return c.status === "ACTIVE" || c.status === "CLOSED_PAST";
}

export function VesselClosuresTab({ closures, locale }: Props) {
  const t = LABELS[locale];
  if (closures.length === 0) {
    return (
      <div className="text-sm text-[color:var(--color-text-muted)] text-center py-8">
        {t.empty}
      </div>
    );
  }

  const sorted = [...closures].sort((a, b) =>
    (b.start_date || "").localeCompare(a.start_date || ""),
  );

  return (
    <ul className="space-y-3">
      {sorted.map((c, i) => {
        const color = statusColor(c.status);
        const live = isActiveToday(c);
        const range = c.end_date
          ? `${c.start_date} → ${c.end_date}`
          : `${c.start_date} → ${t.open}`;
        return (
          <li key={c.id ?? `${c.subarea}-${c.start_date}-${i}`}>
            <Card>
              <Card.Body className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {live ? (
                    <span
                      aria-label={t.activeDot}
                      className="inline-block w-2 h-2 rounded-full"
                      style={{ background: "var(--color-danger)" }}
                    />
                  ) : null}
                  <span
                    className="text-[0.65rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border whitespace-nowrap"
                    style={{
                      color,
                      borderColor: `color-mix(in srgb, ${color} 50%, transparent)`,
                      background: `color-mix(in srgb, ${color} 10%, transparent)`,
                    }}
                  >
                    {c.status}
                  </span>
                  <span className="text-[0.65rem] font-mono uppercase tracking-wider text-[color:var(--color-accent)]">
                    {c.subarea}
                  </span>
                  <span className="ml-auto text-[0.7rem] font-mono text-[color:var(--color-text-muted)]">
                    {range}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[color:var(--color-text)]">
                  {c.title}
                </div>
                <p className="text-xs leading-relaxed text-[color:var(--color-text-muted)]">
                  {c.summary}
                </p>
                {c.source_urls && c.source_urls.length > 0 ? (
                  <div className="text-[0.65rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
                    {t.sources}:{" "}
                    {c.source_urls.map((u, idx) => (
                      <React.Fragment key={u}>
                        {idx > 0 ? " · " : null}
                        <a
                          href={u}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[color:var(--color-accent)] hover:underline normal-case font-mono"
                        >
                          {host(u)}
                        </a>
                      </React.Fragment>
                    ))}
                  </div>
                ) : null}
              </Card.Body>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

export default VesselClosuresTab;
