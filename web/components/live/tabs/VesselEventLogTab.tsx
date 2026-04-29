"use client";

import * as React from "react";
import { severityHex, type SeverityKey } from "@/lib/tokens";

export type VesselLogEvent = {
  id: number | string;
  ts: string;
  event_type: string;
  zone_id?: string | null;
  zone_name?: string | null;
  severity?: string | null;
  lat?: number | null;
  lon?: number | null;
  payload?: Record<string, unknown> | null;
  source?: string | null;
};

type Props = {
  events: VesselLogEvent[];
  locale: "fr" | "en";
};

const LABELS = {
  fr: {
    empty: "Aucun événement live enregistré pour ce navire.",
    source: "Source",
  },
  en: {
    empty: "No live events recorded for this vessel.",
    source: "Source",
  },
} as const;

function severityKey(s: string | null | undefined): SeverityKey {
  if (s === "CRITICAL" || s === "SUSPICIOUS" || s === "WATCH" || s === "CPWF" || s === "NORMAL") {
    return s;
  }
  return "UNKNOWN";
}

function formatTs(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toISOString().replace("T", " ").slice(0, 16) + "Z";
}

function extractSource(payload: Record<string, unknown> | null | undefined): string | null {
  if (!payload) return null;
  const v = (payload as Record<string, unknown>).source;
  return typeof v === "string" ? v : null;
}

export function VesselEventLogTab({ events, locale }: Props) {
  const t = LABELS[locale];
  if (events.length === 0) {
    return (
      <div className="text-sm text-[color:var(--color-text-muted)] text-center py-8">
        {t.empty}
      </div>
    );
  }

  const sorted = [...events].sort(
    (a, b) => Date.parse(b.ts) - Date.parse(a.ts),
  );

  return (
    <ol className="font-mono text-[0.78rem] leading-relaxed border border-[color:var(--color-border)] rounded-md bg-[color:var(--color-bg)] divide-y divide-[color:var(--color-border)]">
      {sorted.map((e) => {
        const sev = severityKey(e.severity);
        const color = severityHex[sev];
        const source = e.source ?? extractSource(e.payload);
        const from =
          e.payload && typeof (e.payload as Record<string, unknown>).from === "string"
            ? ((e.payload as Record<string, unknown>).from as string)
            : null;
        const to =
          e.payload && typeof (e.payload as Record<string, unknown>).to === "string"
            ? ((e.payload as Record<string, unknown>).to as string)
            : null;
        return (
          <li
            key={e.id}
            className="group px-3 py-1.5 hover:bg-[color:var(--color-surface-2)] transition-colors"
            title={source ? `${t.source}: ${source}` : undefined}
          >
            <span className="text-[color:var(--color-text-muted)]">
              {formatTs(e.ts)}
            </span>
            <span className="mx-2" style={{ color }}>
              {e.event_type}
            </span>
            {e.zone_name || e.zone_id ? (
              <span className="text-[color:var(--color-text)]">
                · {e.zone_name ?? e.zone_id}
              </span>
            ) : null}
            {from && to ? (
              <span className="ml-2 text-[color:var(--color-text-muted)]">
                {from} → {to}
              </span>
            ) : null}
            {e.lat != null && e.lon != null ? (
              <span className="ml-2 text-[color:var(--color-text-muted)]">
                {e.lat.toFixed(2)}, {e.lon.toFixed(2)}
              </span>
            ) : null}
            {source ? (
              <span className="opacity-0 group-hover:opacity-100 transition-opacity ml-2 text-[color:var(--color-text-muted)]">
                · {source}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export default VesselEventLogTab;
