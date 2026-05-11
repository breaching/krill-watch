"use client";

import * as React from "react";
import { Card } from "@/components/ui";

export type FishingHourPoint = {
  ts: string;
  hours: number;
};

export type VesselActivitySource = {
  summary: {
    last_seen: string | null;
    last_position: { lat: number; lon: number; ts: string } | null;
    current_zones: string[];
    mmsi: string | null;
  };
  activity?: {
    fishing_hours_7d?: number | null;
    fishing_hours_24h_series?: FishingHourPoint[] | null;
    sog_knots?: number | null;
    cog_deg?: number | null;
  } | null;
};

type Props = {
  data: VesselActivitySource;
  locale: "fr" | "en";
};

const LABELS = {
  fr: {
    lastSeen: "Dernière position",
    position: "Coordonnées",
    speed: "Vitesse",
    course: "Cap",
    fishing7d: "Pêche (7 jours)",
    fishing24h: "Pêche (24 h)",
    zones: "Zones actuelles",
    none: "-",
    knots: "kn",
    degrees: "°",
    hours: "h",
    on: "le",
    noFishing: "Aucune activité de pêche détectée sur 24 h.",
    openMt: "Ouvrir sur MarineTraffic →",
    just: "à l'instant",
  },
  en: {
    lastSeen: "Last seen",
    position: "Coordinates",
    speed: "Speed",
    course: "Course",
    fishing7d: "Fishing (7 days)",
    fishing24h: "Fishing (24 h)",
    zones: "Current zones",
    none: "-",
    knots: "kn",
    degrees: "°",
    hours: "h",
    on: "on",
    noFishing: "No fishing activity detected in the last 24 h.",
    openMt: "Open on MarineTraffic →",
    just: "just now",
  },
} as const;

function formatRelative(ts: string | null, locale: "fr" | "en"): string {
  if (!ts) return "-";
  const t = Date.parse(ts);
  if (!Number.isFinite(t)) return "-";
  const diffMin = Math.round((Date.now() - t) / 60000);
  if (diffMin < 1) return LABELS[locale].just;
  if (diffMin < 60) return locale === "fr" ? `il y a ${diffMin} min` : `${diffMin} min ago`;
  const h = Math.round(diffMin / 60);
  if (h < 24) return locale === "fr" ? `il y a ${h} h` : `${h} h ago`;
  const d = Math.round(h / 24);
  return locale === "fr" ? `il y a ${d} j` : `${d} d ago`;
}

function formatAbs(ts: string | null, locale: "fr" | "en"): string {
  if (!ts) return "-";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function marineTrafficUrl(mmsi: string | null): string | null {
  if (!mmsi) return null;
  return `https://www.marinetraffic.com/en/ais/details/ships/mmsi:${mmsi}`;
}

export function VesselActivityTab({ data, locale }: Props) {
  const t = LABELS[locale];
  const sum = data.summary;
  const act = data.activity ?? {};
  const last = sum.last_position;
  const series = act.fishing_hours_24h_series ?? [];
  const mtUrl = marineTrafficUrl(sum.mmsi);

  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-3">
        <Stat
          label={t.lastSeen}
          value={
            sum.last_seen ? (
              <span>
                <span>{formatRelative(sum.last_seen, locale)}</span>
                <span className="block text-[0.65rem] font-mono text-[color:var(--color-text-muted)]">
                  {t.on} {formatAbs(sum.last_seen, locale)}
                </span>
              </span>
            ) : (
              t.none
            )
          }
        />
        <Stat
          label={t.position}
          value={
            last ? (
              <span className="font-mono text-[0.85rem]">
                {last.lat.toFixed(3)}, {last.lon.toFixed(3)}
              </span>
            ) : (
              t.none
            )
          }
          extra={
            mtUrl ? (
              <a
                href={mtUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[0.65rem] font-mono uppercase tracking-wider text-[color:var(--color-accent)] hover:underline"
              >
                {t.openMt}
              </a>
            ) : null
          }
        />
        <Stat
          label={t.speed}
          value={
            act.sog_knots != null ? (
              <span className="font-mono">
                {act.sog_knots.toFixed(1)} {t.knots}
              </span>
            ) : (
              t.none
            )
          }
        />
        <Stat
          label={t.course}
          value={
            act.cog_deg != null ? (
              <span className="font-mono">
                {Math.round(act.cog_deg)}
                {t.degrees}
              </span>
            ) : (
              t.none
            )
          }
        />
      </div>

      <Card>
        <Card.Header>
          <h4 className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
            {t.fishing7d}
          </h4>
        </Card.Header>
        <Card.Body className="flex items-baseline justify-between gap-4">
          <span className="text-2xl font-bold">
            {act.fishing_hours_7d != null
              ? `${act.fishing_hours_7d} ${t.hours}`
              : t.none}
          </span>
          <Sparkline data={series} ariaLabel={t.fishing24h} />
        </Card.Body>
      </Card>

      {sum.current_zones.length > 0 ? (
        <div>
          <h4 className="text-[0.7rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
            {t.zones}
          </h4>
          <ul className="flex flex-wrap gap-1.5">
            {sum.current_zones.map((z) => (
              <li
                key={z}
                className="text-[0.7rem] font-mono uppercase tracking-wider px-2 py-1 rounded-full border border-[color:var(--color-border)] text-[color:var(--color-text)]"
              >
                {z}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function Stat({
  label,
  value,
  extra,
}: {
  label: string;
  value: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-3">
      <div className="text-[0.65rem] font-mono uppercase tracking-wider text-[color:var(--color-text-muted)]">
        {label}
      </div>
      <div className="mt-1 text-[color:var(--color-text)]">{value}</div>
      {extra ? <div className="mt-1.5">{extra}</div> : null}
    </div>
  );
}

function Sparkline({
  data,
  ariaLabel,
  width = 100,
  height = 28,
}: {
  data: FishingHourPoint[];
  ariaLabel: string;
  width?: number;
  height?: number;
}) {
  if (data.length < 2) {
    return (
      <span className="text-[0.65rem] font-mono text-[color:var(--color-text-muted)]">
        -
      </span>
    );
  }
  const max = Math.max(...data.map((p) => p.hours), 0.0001);
  const stepX = width / (data.length - 1);
  const points = data
    .map((p, i) => {
      const x = i * stepX;
      const y = height - (p.hours / max) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
    >
      <polyline
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth={1.5}
        points={points}
      />
    </svg>
  );
}

export default VesselActivityTab;
