// Headless React renderers consumed by the /api/og/* endpoints (P3-T03).
// Each function returns a JSX tree that Satori can rasterise to a 1200×630
// PNG. Satori does not run real CSS — only inline styles on flex elements,
// SVG, and a handful of typography rules — so the components below are
// deliberately verbose and avoid Tailwind classes.

import type { Incident } from "@/lib/incidents";
import type { VesselSummary } from "@/lib/krill-watch";
import type { Campaign } from "@/lib/campaigns";
import { buildIncidentHeadline, formatDetectedAt } from "@/lib/incidents";
import { severityHex } from "@/lib/tokens";
import type { Locale } from "@/lib/i18n";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const COLOR_BG = "#06080d";
const COLOR_SURFACE = "#0e1320";
const COLOR_TEXT = "#e7ecf3";
const COLOR_TEXT_MUTED = "#97a2b6";
const COLOR_ACCENT = "#ff6b3d";
const COLOR_BORDER = "#1f2740";

// Satori chokes on multi-codepoint flag emojis without an emoji font, so we
// always render flags as the ISO code in a small monospace pill.
function flagPill(code: string | null | undefined) {
  if (!code) return null;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: COLOR_SURFACE,
        border: `1px solid ${COLOR_BORDER}`,
        borderRadius: 8,
        padding: "6px 12px",
        fontSize: 22,
        fontFamily: "monospace",
        letterSpacing: 1.5,
        color: COLOR_TEXT,
      }}
    >
      {code.toUpperCase()}
    </div>
  );
}

function brandLockup() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        color: COLOR_TEXT_MUTED,
        fontFamily: "monospace",
        fontSize: 22,
        textTransform: "uppercase",
        letterSpacing: 2,
      }}
    >
      <div
        style={{
          width: 14,
          height: 14,
          background: COLOR_ACCENT,
          borderRadius: 999,
          boxShadow: `0 0 18px ${COLOR_ACCENT}`,
        }}
      />
      <span>krill-watch</span>
    </div>
  );
}

function severityChip(severity: "CRITICAL" | "SUSPICIOUS" | "WATCH") {
  const color = severityHex[severity];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        color,
        border: `1px solid ${color}`,
        borderRadius: 999,
        padding: "8px 18px",
        fontFamily: "monospace",
        fontSize: 22,
        textTransform: "uppercase",
        letterSpacing: 2,
        background: `${color}1a`,
      }}
    >
      <div
        style={{
          width: 10,
          height: 10,
          background: color,
          borderRadius: 999,
        }}
      />
      <span>{severity}</span>
    </div>
  );
}

// Abstract "map" — a dark rounded rectangle with a vignette of the
// incident's severity colour and a pulsing dot at the centre. Satori can't
// render a real raster basemap but this gets the visual idea across.
function abstractMap(severity: "CRITICAL" | "SUSPICIOUS" | "WATCH") {
  const color = severityHex[severity];
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: 480,
        height: 200,
        borderRadius: 16,
        overflow: "hidden",
        border: `1px solid ${COLOR_BORDER}`,
        background: `radial-gradient(circle at 30% 50%, ${color}33 0%, ${COLOR_SURFACE} 70%)`,
      }}
    >
      <svg
        width={480}
        height={200}
        style={{ position: "absolute", inset: 0 }}
        viewBox="0 0 480 200"
      >
        <g stroke={COLOR_BORDER} strokeWidth={1} fill="none">
          {Array.from({ length: 5 }).map((_, i) => (
            <line key={`h${i}`} x1={0} y1={(i + 1) * 40} x2={480} y2={(i + 1) * 40} />
          ))}
          {Array.from({ length: 7 }).map((_, i) => (
            <line key={`v${i}`} x1={(i + 1) * 60} y1={0} x2={(i + 1) * 60} y2={200} />
          ))}
        </g>
        <circle cx={150} cy={100} r={12} fill={color} />
        <circle
          cx={150}
          cy={100}
          r={28}
          fill="none"
          stroke={color}
          strokeWidth={3}
          opacity={0.6}
        />
        <circle
          cx={150}
          cy={100}
          r={50}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          opacity={0.3}
        />
      </svg>
    </div>
  );
}

const FRAME_STYLE = {
  width: OG_WIDTH,
  height: OG_HEIGHT,
  display: "flex" as const,
  flexDirection: "column" as const,
  backgroundColor: COLOR_BG,
  backgroundImage:
    "radial-gradient(circle at 90% 0%, rgba(255,107,61,0.18) 0%, rgba(6,8,13,0) 50%)",
  color: COLOR_TEXT,
  fontFamily: "Inter, system-ui, sans-serif",
  padding: 56,
};

export function renderIncidentOg(incident: Incident, locale: Locale) {
  const headline = buildIncidentHeadline(incident, locale);
  const detected = formatDetectedAt(incident.detectedAt, locale);
  const meta: string[] = [];
  if (incident.vessel.flag) meta.push(incident.vessel.flag.toUpperCase());
  if (typeof incident.score === "number") meta.push(`score ${incident.score.toFixed(2)}`);
  if (incident.position) {
    meta.push(
      `${incident.position.lat.toFixed(2)}°, ${incident.position.lon.toFixed(2)}°`,
    );
  }

  return (
    <div style={FRAME_STYLE}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          marginBottom: 28,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {severityChip(incident.severity)}
          <span
            style={{
              color: COLOR_TEXT_MUTED,
              fontFamily: "monospace",
              fontSize: 22,
              letterSpacing: 1,
            }}
          >
            {detected}
          </span>
        </div>
        {brandLockup()}
      </div>

      <div
        style={{
          display: "flex",
          fontSize: 64,
          fontWeight: 800,
          lineHeight: 1.1,
          letterSpacing: -1,
          maxWidth: 1080,
          marginBottom: 28,
        }}
      >
        {truncateChars(headline, 90)}
      </div>

      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 32,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              color: COLOR_TEXT,
              fontSize: 30,
              fontWeight: 600,
            }}
          >
            {flagPill(incident.vessel.flag)}
            <span>{incident.vessel.name}</span>
          </div>
          {meta.length > 0 && (
            <div
              style={{
                display: "flex",
                color: COLOR_TEXT_MUTED,
                fontFamily: "monospace",
                fontSize: 22,
                letterSpacing: 1,
              }}
            >
              {meta.join("  ·  ")}
            </div>
          )}
        </div>
        {abstractMap(incident.severity)}
      </div>
    </div>
  );
}

export function renderVesselOg(vessel: VesselSummary, locale: Locale) {
  const severity = vessel.severity?.toUpperCase() ?? "UNKNOWN";
  const color =
    severityHex[severity as keyof typeof severityHex] ?? severityHex.UNKNOWN;
  const subtitleParts: string[] = [];
  if (vessel.imo) subtitleParts.push(`IMO ${vessel.imo}`);
  if (vessel.mmsi) subtitleParts.push(`MMSI ${vessel.mmsi}`);
  if (vessel.flag) subtitleParts.push(vessel.flag.toUpperCase());

  return (
    <div style={FRAME_STYLE}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          marginBottom: 28,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          {flagPill(vessel.flag)}
          <span
            style={{
              fontSize: 28,
              fontFamily: "monospace",
              color: COLOR_TEXT_MUTED,
              textTransform: "uppercase",
              letterSpacing: 2,
            }}
          >
            {locale === "fr" ? "Navire suivi" : "Tracked vessel"}
          </span>
        </div>
        {brandLockup()}
      </div>

      <div
        style={{
          display: "flex",
          fontSize: 80,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: -1,
          marginBottom: 16,
        }}
      >
        {truncateChars(vessel.name, 40)}
      </div>

      <div
        style={{
          display: "flex",
          color: COLOR_TEXT_MUTED,
          fontFamily: "monospace",
          fontSize: 24,
          letterSpacing: 1,
        }}
      >
        {subtitleParts.join("  ·  ") || (locale === "fr" ? "Identité partielle" : "Partial identity")}
      </div>

      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "flex-end",
          gap: 24,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            color,
            border: `1px solid ${color}`,
            borderRadius: 999,
            padding: "10px 22px",
            fontFamily: "monospace",
            fontSize: 26,
            textTransform: "uppercase",
            letterSpacing: 2,
            background: `${color}1a`,
          }}
        >
          <div
            style={{ width: 12, height: 12, background: color, borderRadius: 999 }}
          />
          <span>{severity}</span>
        </div>
        {vessel.current_zones.length > 0 && (
          <div
            style={{
              display: "flex",
              color: COLOR_TEXT_MUTED,
              fontFamily: "monospace",
              fontSize: 22,
              letterSpacing: 1,
            }}
          >
            {locale === "fr" ? "Zones :" : "Zones:"}{" "}
            {vessel.current_zones.slice(0, 3).join(", ")}
          </div>
        )}
      </div>
    </div>
  );
}

function truncateChars(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function renderCampaignOg(
  campaign: Campaign,
  copy: { tag: string; title: string; lead: string },
  locale: Locale,
) {
  // Cap aggressively so a too-long title can't crowd out the lead. Two
  // lines max at 72 px ≈ 60 chars; lead at 26 px three lines ≈ 180 chars.
  const titleText = truncateChars(copy.title, 70);
  const leadText = truncateChars(copy.lead, 200);

  return (
    <div
      style={{
        width: OG_WIDTH,
        height: OG_HEIGHT,
        display: "flex",
        flexDirection: "column",
        background: campaign.bgGradient,
        color: COLOR_TEXT,
        fontFamily: "Inter, system-ui, sans-serif",
        padding: 64,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            color: campaign.primaryColor,
            fontFamily: "monospace",
            fontSize: 22,
            textTransform: "uppercase",
            letterSpacing: 3,
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              background: campaign.primaryColor,
              borderRadius: 999,
              boxShadow: `0 0 16px ${campaign.primaryColor}`,
            }}
          />
          <span>{copy.tag}</span>
        </div>
        {brandLockup()}
      </div>

      <div
        style={{
          display: "flex",
          marginTop: 36,
          fontSize: 72,
          fontWeight: 800,
          lineHeight: 1.05,
          letterSpacing: -2,
          maxWidth: 1080,
        }}
      >
        {titleText}
      </div>

      <div
        style={{
          display: "flex",
          marginTop: 22,
          fontSize: 26,
          color: COLOR_TEXT_MUTED,
          maxWidth: 1000,
          lineHeight: 1.35,
        }}
      >
        {leadText}
      </div>

      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "flex-end",
          justifyContent: "space-between",
          color: COLOR_TEXT_MUTED,
          fontFamily: "monospace",
          fontSize: 22,
          letterSpacing: 1,
        }}
      >
        <span>
          {locale === "fr"
            ? "Campagne CPWF · krill-watch"
            : "CPWF campaign · krill-watch"}
        </span>
      </div>
    </div>
  );
}

export function renderFallbackOg() {
  return (
    <div style={FRAME_STYLE}>
      <div style={{ display: "flex", width: "100%", marginBottom: 80 }}>
        {brandLockup()}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 120,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: -3,
          color: COLOR_TEXT,
          marginBottom: 24,
        }}
      >
        krill-watch
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 32,
          color: COLOR_TEXT_MUTED,
          maxWidth: 900,
          lineHeight: 1.3,
        }}
      >
        Maritime OSINT — industrial fleets inside protected waters.
      </div>
    </div>
  );
}
