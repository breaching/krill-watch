import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { severityHex, type SeverityKey } from "@/lib/tokens";

// T02 (LiveTrackerMap) is not yet shipped, so we render a deliberate-looking
// static SVG of the Southern Ocean with colored dots for the latest positions.
// The whole tile is a link to the live tracker.

type Position = {
  lat: number;
  lon: number;
  severity: string;
};

type Props = {
  locale: Locale;
  positions: Position[];
};

const VIEW = { width: 240, height: 160 } as const;
// Crop to the Southern Ocean: latitudes [-90, -45], longitudes [-180, 180].
const LAT_MIN = -90;
const LAT_MAX = -45;
const LON_MIN = -180;
const LON_MAX = 180;

function project(lat: number, lon: number): { x: number; y: number } {
  const x =
    ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * VIEW.width;
  const y =
    ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * VIEW.height;
  return { x, y };
}

function severityKey(s: string): SeverityKey {
  if (s === "CRITICAL" || s === "SUSPICIOUS" || s === "WATCH" || s === "CPWF" || s === "NORMAL") {
    return s;
  }
  return "UNKNOWN";
}

export function HeroMiniMap({ locale, positions }: Props) {
  const visible = positions
    .filter(
      (p) =>
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lon) &&
        p.lat <= LAT_MAX &&
        p.lat >= LAT_MIN,
    )
    .slice(0, 80);

  return (
    <Link
      href={`/${locale}/live`}
      aria-label={
        locale === "fr" ? "Ouvrir la carte live" : "Open the live map"
      }
      className="hidden md:block relative rounded-xl overflow-hidden border border-[color:var(--color-border)] hover:border-[color:var(--color-accent)] transition-colors"
      style={{
        width: VIEW.width,
        height: VIEW.height,
        background:
          "linear-gradient(180deg, #0a1428 0%, #060b18 70%, #050913 100%)",
      }}
    >
      <svg
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        width={VIEW.width}
        height={VIEW.height}
        aria-hidden="true"
      >
        {/* graticule lines (parallels every 10°) */}
        {[-50, -60, -70, -80].map((lat) => {
          const { y } = project(lat, 0);
          return (
            <line
              key={`p-${lat}`}
              x1={0}
              y1={y}
              x2={VIEW.width}
              y2={y}
              stroke="rgba(94,200,255,0.08)"
              strokeWidth={0.5}
            />
          );
        })}
        {/* meridians every 60° */}
        {[-120, -60, 0, 60, 120].map((lon) => {
          const { x } = project(-50, lon);
          return (
            <line
              key={`m-${lon}`}
              x1={x}
              y1={0}
              x2={x}
              y2={VIEW.height}
              stroke="rgba(94,200,255,0.08)"
              strokeWidth={0.5}
            />
          );
        })}
        {/* simplified Antarctic landmass (concentric ellipses suggest ice shelf) */}
        <ellipse
          cx={VIEW.width / 2}
          cy={project(-90, 0).y}
          rx={VIEW.width * 0.42}
          ry={VIEW.height * 0.32}
          fill="rgba(231,236,243,0.06)"
          stroke="rgba(231,236,243,0.18)"
          strokeWidth={0.8}
        />
        <ellipse
          cx={VIEW.width / 2}
          cy={project(-90, 0).y}
          rx={VIEW.width * 0.28}
          ry={VIEW.height * 0.2}
          fill="rgba(231,236,243,0.08)"
        />
        {/* CCAMLR boundary at -60° (visual cue) */}
        <line
          x1={0}
          y1={project(-60, 0).y}
          x2={VIEW.width}
          y2={project(-60, 0).y}
          stroke="rgba(255,107,61,0.35)"
          strokeWidth={0.8}
          strokeDasharray="3 3"
        />
        {visible.map((p, idx) => {
          const { x, y } = project(p.lat, p.lon);
          const key = severityKey(p.severity);
          const color = severityHex[key];
          const r = key === "CRITICAL" ? 2.6 : key === "SUSPICIOUS" ? 2.2 : 1.6;
          return (
            <circle
              key={`v-${idx}`}
              cx={x}
              cy={y}
              r={r}
              fill={color}
              opacity={key === "NORMAL" || key === "UNKNOWN" ? 0.5 : 0.95}
            />
          );
        })}
      </svg>
      <span
        className="absolute bottom-1.5 right-2 text-[0.65rem] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded"
        style={{
          color: "var(--color-accent)",
          background: "rgba(6,8,13,0.7)",
        }}
      >
        {locale === "fr" ? "Carte live →" : "Live map →"}
      </span>
    </Link>
  );
}

export default HeroMiniMap;
