"use client";

import * as React from "react";
import { Card } from "@/components/ui";

export type VesselIncident = {
  id: string;
  date: string;
  vessel_slug?: string | null;
  incident_type: string;
  title: string;
  summary: string;
  source_urls: string[];
  confidence: "HIGH" | "MEDIUM" | "LOW" | string;
  tags?: string[];
};

type Props = {
  incidents: VesselIncident[];
  locale: "fr" | "en";
};

const LABELS = {
  fr: {
    empty: "Aucun incident documenté pour ce navire.",
    sources: "Sources",
    fleetWide: "Toute la flotte",
    vesselSpecific: "Ce navire",
    confidenceHigh: "Confiance haute",
    confidenceMedium: "Confiance moyenne",
    confidenceLow: "Confiance faible",
  },
  en: {
    empty: "No documented incidents for this vessel.",
    sources: "Sources",
    fleetWide: "Fleet-wide",
    vesselSpecific: "This vessel",
    confidenceHigh: "High confidence",
    confidenceMedium: "Medium confidence",
    confidenceLow: "Low confidence",
  },
} as const;

function confidenceTone(c: string): { color: string; label: keyof typeof LABELS.fr } {
  const u = c.toUpperCase();
  if (u === "HIGH") return { color: "var(--color-good)", label: "confidenceHigh" };
  if (u === "MEDIUM") return { color: "var(--color-warn)", label: "confidenceMedium" };
  return { color: "var(--color-text-muted)", label: "confidenceLow" };
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function VesselIncidentsTab({ incidents, locale }: Props) {
  const t = LABELS[locale];
  if (incidents.length === 0) {
    return (
      <div className="text-sm text-[color:var(--color-text-muted)] text-center py-8">
        {t.empty}
      </div>
    );
  }

  const sorted = [...incidents].sort((a, b) =>
    (b.date || "").localeCompare(a.date || ""),
  );

  return (
    <ul className="space-y-3">
      {sorted.map((inc) => {
        const tone = confidenceTone(inc.confidence);
        const isVessel = !!inc.vessel_slug;
        return (
          <li key={inc.id}>
            <Card>
              <Card.Body className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[0.65rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border border-[color:var(--color-border)] text-[color:var(--color-text-muted)]">
                    {isVessel ? t.vesselSpecific : t.fleetWide}
                  </span>
                  <span
                    className="text-[0.65rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border whitespace-nowrap"
                    style={{
                      color: tone.color,
                      borderColor: `color-mix(in srgb, ${tone.color} 50%, transparent)`,
                      background: `color-mix(in srgb, ${tone.color} 10%, transparent)`,
                    }}
                    title={t[tone.label]}
                  >
                    {inc.confidence}
                  </span>
                  <span className="ml-auto text-[0.7rem] font-mono text-[color:var(--color-text-muted)]">
                    {inc.date}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[color:var(--color-text)]">
                  {inc.title}
                </div>
                <p className="text-xs leading-relaxed text-[color:var(--color-text-muted)]">
                  {inc.summary}
                </p>
                {(inc.source_urls ?? []).length > 0 ? (
                  <div className="text-[0.65rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
                    {t.sources}:{" "}
                    {(inc.source_urls ?? []).map((u, i) => (
                      <React.Fragment key={u}>
                        {i > 0 ? " · " : null}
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

export default VesselIncidentsTab;
