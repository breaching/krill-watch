"use client";

import * as React from "react";
import { Card } from "@/components/ui";
import { severityHex, type SeverityKey } from "@/lib/tokens";

export type VesselAlert = {
  id?: string | number;
  start: string;
  severity: string;
  duration_hours?: number | null;
  start_lat?: number | null;
  start_lon?: number | null;
  end_lat?: number | null;
  end_lon?: number | null;
  zones_entered?: string[] | null;
  event_type?: string;
  detail?: string;
};

type Props = {
  alerts: VesselAlert[];
  locale: "fr" | "en";
  onAlertClick?: (lat: number, lon: number) => void;
};

const LABELS = {
  fr: {
    empty: "Aucune alerte sévère sur les 30 derniers jours.",
    gap: "Coupure AIS",
    duration: "durée",
    zones: "zones",
    on: "Centrer la carte",
  },
  en: {
    empty: "No severe alerts in the last 30 days.",
    gap: "AIS gap",
    duration: "duration",
    zones: "zones",
    on: "Recenter map",
  },
} as const;

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function severityKey(s: string | null | undefined): SeverityKey {
  if (s === "CRITICAL" || s === "SUSPICIOUS" || s === "WATCH" || s === "CPWF" || s === "NORMAL") {
    return s;
  }
  return "UNKNOWN";
}

function formatTs(ts: string, locale: "fr" | "en"): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function VesselAlertsTab({ alerts, locale, onAlertClick }: Props) {
  const t = LABELS[locale];
  const cutoff = Date.now() - THIRTY_DAYS_MS;
  const recent = alerts
    .filter((a) => {
      const ts = Date.parse(a.start);
      return Number.isFinite(ts) && ts >= cutoff;
    })
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start));

  if (recent.length === 0) {
    return <Empty>{t.empty}</Empty>;
  }

  return (
    <ul className="space-y-2.5">
      {recent.map((a, i) => {
        const sev = severityKey(a.severity);
        const color = severityHex[sev];
        const titleParts: string[] = [];
        if (a.event_type) titleParts.push(a.event_type);
        else titleParts.push(t.gap);
        if (a.zones_entered && a.zones_entered.length > 0) {
          titleParts.push(a.zones_entered.join(", "));
        }
        const title = titleParts.join(" · ");
        const canClick =
          onAlertClick && a.start_lat != null && a.start_lon != null;
        const handleClick = canClick
          ? () => onAlertClick!(a.start_lat as number, a.start_lon as number)
          : undefined;
        const body = (
          <Card.Body className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="text-[0.65rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border whitespace-nowrap"
                style={{
                  color,
                  borderColor: `color-mix(in srgb, ${color} 50%, transparent)`,
                  background: `color-mix(in srgb, ${color} 10%, transparent)`,
                }}
              >
                {a.severity}
              </span>
              <span className="text-sm font-semibold text-[color:var(--color-text)]">
                {title}
              </span>
              <span className="ml-auto text-[0.7rem] font-mono text-[color:var(--color-text-muted)]">
                {formatTs(a.start, locale)}
              </span>
            </div>
            <div className="text-xs text-[color:var(--color-text-muted)]">
              {a.detail ? (
                a.detail
              ) : (
                <>
                  {a.start_lat != null && a.start_lon != null ? (
                    <span className="font-mono">
                      {a.start_lat.toFixed(2)}, {a.start_lon.toFixed(2)}
                      {a.end_lat != null && a.end_lon != null ? (
                        <>
                          {" → "}
                          {a.end_lat.toFixed(2)}, {a.end_lon.toFixed(2)}
                        </>
                      ) : null}
                    </span>
                  ) : null}
                  {a.duration_hours != null ? (
                    <span className="ml-2">
                      {t.duration}: {a.duration_hours.toFixed(1)} h
                    </span>
                  ) : null}
                </>
              )}
            </div>
          </Card.Body>
        );
        return (
          <li key={a.id ?? `${a.start}-${i}`}>
            {canClick ? (
              <button
                type="button"
                onClick={handleClick}
                aria-label={`${title} — ${t.on}`}
                className="w-full text-left rounded-xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] cursor-pointer hover:border-[color:var(--color-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] transition-colors"
              >
                {body}
              </button>
            ) : (
              <Card>{body}</Card>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-sm text-[color:var(--color-text-muted)] text-center py-8">
      {children}
    </div>
  );
}

export default VesselAlertsTab;
