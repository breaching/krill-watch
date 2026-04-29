// Auto-generated incident pages — public surface (P3-T02).
//
// The Python pipeline persists incidents in DuckDB and exposes them on
// /api/auto-incidents (list) and /api/auto-incidents/<slug> (detail).
// This module is the typed bridge consumed by `/[locale]/incident/<slug>`
// pages, which generate static params at build/revalidate time and call
// `revalidatePath` via the webhook in web/app/api/revalidate.

import { apiBaseUrl } from "@/lib/krill-watch";
import type { Locale } from "@/lib/i18n";
import {
  CAMPAIGNS,
  type CampaignSlug,
  type Campaign,
} from "@/lib/campaigns";

export type IncidentEventType =
  | "ZONE_ENTERED"
  | "AIS_GAP_OPENED"
  | "TRANSHIPMENT_DETECTED"
  | "SEVERITY_CHANGED";

export type IncidentSeverity = "CRITICAL" | "SUSPICIOUS" | "WATCH";

export type IncidentSource = {
  url: string;
  title: string;
};

export type Incident = {
  slug: string;
  detectedAt: string;
  vessel: { slug: string; name: string; flag: string | null };
  eventType: IncidentEventType;
  zoneCode: string | null;
  severity: IncidentSeverity;
  score: number | null;
  position: { lat: number; lon: number } | null;
  details: Record<string, unknown>;
  sources: IncidentSource[];
  campaignSlug: CampaignSlug | null;
};

// Server-side wire shape returned by FastAPI. All keys are snake_case;
// we normalise to camelCase + null defaults inside the parser so the rest
// of the front-end never touches the raw shape.
type WireIncident = {
  slug: string;
  detected_at: string | null;
  vessel_slug: string;
  vessel_name: string;
  vessel_flag: string | null;
  event_type: string;
  zone_code: string | null;
  severity: string;
  score: number | null;
  position_lat: number | null;
  position_lon: number | null;
  details: Record<string, unknown> | null;
  sources: unknown;
  created_at: string | null;
  revalidated_at: string | null;
};

const VALID_EVENT_TYPES: ReadonlySet<IncidentEventType> = new Set([
  "ZONE_ENTERED",
  "AIS_GAP_OPENED",
  "TRANSHIPMENT_DETECTED",
  "SEVERITY_CHANGED",
]);

const VALID_SEVERITIES: ReadonlySet<IncidentSeverity> = new Set([
  "CRITICAL",
  "SUSPICIOUS",
  "WATCH",
]);

function deriveCampaignSlug(vesselSlug: string, vesselFlag: string | null): CampaignSlug | null {
  // Strict slug match wins over flag fallback so the krill list (whose
  // vessels are explicit) never gets pulled into the flag-based galapagos
  // / west-africa buckets.
  for (const c of Object.values(CAMPAIGNS) as Campaign[]) {
    if (c.vesselSlugs?.includes(vesselSlug)) return c.slug;
  }
  if (vesselFlag) {
    const flagUpper = vesselFlag.toUpperCase();
    for (const c of Object.values(CAMPAIGNS) as Campaign[]) {
      if (c.vesselFlags?.map((f) => f.toUpperCase()).includes(flagUpper)) {
        return c.slug;
      }
    }
  }
  return null;
}

function normaliseSources(raw: unknown): IncidentSource[] {
  if (!Array.isArray(raw)) return [];
  const out: IncidentSource[] = [];
  for (const item of raw) {
    if (item && typeof item === "object") {
      const src = item as Record<string, unknown>;
      const url = typeof src.url === "string" ? src.url : null;
      if (!url) continue;
      const title =
        typeof src.title === "string" && src.title.trim()
          ? src.title.trim()
          : url;
      out.push({ url, title });
    } else if (typeof item === "string") {
      out.push({ url: item, title: item });
    }
  }
  return out;
}

function parseIncident(wire: WireIncident): Incident | null {
  if (!wire.detected_at) return null;
  if (!VALID_EVENT_TYPES.has(wire.event_type as IncidentEventType)) return null;
  if (!VALID_SEVERITIES.has(wire.severity as IncidentSeverity)) return null;

  const position =
    typeof wire.position_lat === "number" && typeof wire.position_lon === "number"
      ? { lat: wire.position_lat, lon: wire.position_lon }
      : null;

  return {
    slug: wire.slug,
    detectedAt: wire.detected_at,
    vessel: {
      slug: wire.vessel_slug,
      name: wire.vessel_name,
      flag: wire.vessel_flag,
    },
    eventType: wire.event_type as IncidentEventType,
    zoneCode: wire.zone_code,
    severity: wire.severity as IncidentSeverity,
    score: wire.score,
    position,
    details: wire.details ?? {},
    sources: normaliseSources(wire.sources),
    campaignSlug: deriveCampaignSlug(wire.vessel_slug, wire.vessel_flag),
  };
}

export async function fetchIncident(
  slug: string,
  options?: { revalidateSeconds?: number },
): Promise<Incident | null> {
  const base = apiBaseUrl();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/auto-incidents/${encodeURIComponent(slug)}`, {
      next: {
        revalidate: options?.revalidateSeconds ?? 300,
        tags: [`incident-${slug}`],
      },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const wire = (await res.json()) as WireIncident;
    return parseIncident(wire);
  } catch {
    return null;
  }
}

export async function fetchIncidentsList(
  limit = 50,
): Promise<Incident[]> {
  const base = apiBaseUrl();
  if (!base) return [];
  try {
    const res = await fetch(`${base}/api/auto-incidents?limit=${limit}`, {
      next: { revalidate: 60, tags: ["incidents-list"] },
      headers: { accept: "application/json" },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { incidents?: WireIncident[] };
    if (!Array.isArray(data.incidents)) return [];
    return data.incidents
      .map(parseIncident)
      .filter((x): x is Incident => x !== null);
  } catch {
    return [];
  }
}

// Headline templates — kept in this module rather than the i18n dict
// because they need runtime interpolation of dynamic vessel/zone names
// from the wire payload. Localisation strings here are short enough to
// inline; if they grow we'll move them under getDict().incident.
const HEADLINE_TEMPLATES: Record<
  IncidentEventType,
  Record<Locale, (i: Incident) => string>
> = {
  ZONE_ENTERED: {
    en: (i) =>
      i.zoneCode
        ? `${i.vessel.name} entered ${formatZoneEN(i.zoneCode)}`
        : `${i.vessel.name} entered protected waters`,
    fr: (i) =>
      i.zoneCode
        ? `${i.vessel.name} est entré dans ${formatZoneFR(i.zoneCode)}`
        : `${i.vessel.name} est entré en zone protégée`,
  },
  AIS_GAP_OPENED: {
    en: (i) => {
      const hours = readGapHours(i);
      const where = i.zoneCode ? ` in ${formatZoneEN(i.zoneCode)}` : "";
      return hours
        ? `${i.vessel.name} went dark${where} for ${hours} h`
        : `${i.vessel.name} went dark${where}`;
    },
    fr: (i) => {
      const hours = readGapHours(i);
      const where = i.zoneCode ? ` dans ${formatZoneFR(i.zoneCode)}` : "";
      return hours
        ? `${i.vessel.name} a coupé son AIS${where} pendant ${hours} h`
        : `${i.vessel.name} a coupé son AIS${where}`;
    },
  },
  TRANSHIPMENT_DETECTED: {
    en: (i) => {
      const partner = readPartnerName(i);
      return partner
        ? `Suspected at-sea transhipment between ${i.vessel.name} and ${partner}`
        : `Suspected at-sea transhipment by ${i.vessel.name}`;
    },
    fr: (i) => {
      const partner = readPartnerName(i);
      return partner
        ? `Transbordement suspecté en mer entre ${i.vessel.name} et ${partner}`
        : `Transbordement suspecté par ${i.vessel.name}`;
    },
  },
  SEVERITY_CHANGED: {
    en: (i) => `${i.vessel.name} severity raised to ${i.severity}`,
    fr: (i) => `${i.vessel.name} reclassé en ${i.severity}`,
  },
};

// Zone codes from the maritime-zones extension (Marine Regions / WDPA /
// IWC). Kept locale-aware here so a generic formatter can stay generic
// while the campaign-specific lookups read naturally in the headline.
const ZONE_LABELS_EN: Record<string, string> = {
  "EEZ-SEN": "Senegal's EEZ",
  "EEZ-MRT": "Mauritania's EEZ",
  "EEZ-GIN": "Guinea's EEZ",
  "GMR-Galapagos": "the Galápagos Marine Reserve",
  "IWC-SO-Sanctuary": "the IWC Southern Ocean Whale Sanctuary",
};

const ZONE_LABELS_FR: Record<string, string> = {
  "EEZ-SEN": "la ZEE du Sénégal",
  "EEZ-MRT": "la ZEE de la Mauritanie",
  "EEZ-GIN": "la ZEE de la Guinée",
  "GMR-Galapagos": "la Réserve marine des Galápagos",
  "IWC-SO-Sanctuary": "le Sanctuaire CBI de l'océan Austral",
};

function formatZoneEN(zoneCode: string): string {
  if (/^\d+\.\d+$/.test(zoneCode)) return `CCAMLR Subarea ${zoneCode}`;
  return ZONE_LABELS_EN[zoneCode] ?? zoneCode;
}

function formatZoneFR(zoneCode: string): string {
  if (/^\d+\.\d+$/.test(zoneCode)) return `la sous-zone CCAMLR ${zoneCode}`;
  return ZONE_LABELS_FR[zoneCode] ?? zoneCode;
}

function readGapHours(i: Incident): number | null {
  const v = i.details?.gap_hours;
  return typeof v === "number" && v > 0 ? Math.round(v) : null;
}

function readPartnerName(i: Incident): string | null {
  const v = i.details?.partner_name;
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export function buildIncidentHeadline(incident: Incident, locale: Locale): string {
  return HEADLINE_TEMPLATES[incident.eventType][locale](incident);
}

export function formatDetectedAt(iso: string, locale: Locale): string {
  // Stable UTC formatting — never depends on the rendering environment's
  // timezone, which would otherwise cause server/client hydration mismatch.
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toISOString().slice(0, 10);
  const time = d.toISOString().slice(11, 16);
  return locale === "fr" ? `${date} à ${time} UTC` : `${date} ${time} UTC`;
}
