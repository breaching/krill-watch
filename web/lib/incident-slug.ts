// Deterministic slug generator for auto-detected incident pages
// (P3-T01). The same algorithm exists on the Python side in
// server/services/incident_emitter.py - keep them in sync.
//
// Format: "<yyyy-mm-dd>-<vessel-slug-kebab>-<event-kebab>[-<zone-kebab>]"
// e.g. "2026-04-28-antarctic-endurance-zone-entered-48-1"
//
// Idempotency: identical inputs always produce identical output, so
// repeated detections of the "same" incident upsert into the same row
// instead of stacking duplicates.

export type IncidentEventType =
  | "ZONE_ENTERED"
  | "AIS_GAP_OPENED"
  | "TRANSHIPMENT_DETECTED"
  | "SEVERITY_CHANGED";

export type IncidentSlugInput = {
  vesselSlug: string;
  eventType: IncidentEventType;
  zoneCode: string | null;
  detectedAt: Date | string;
};

function kebab(input: string): string {
  return input
    .toLowerCase()
    .replace(/[_\s.]+/g, "-")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function isoDate(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "0000-00-00";
  return date.toISOString().slice(0, 10);
}

export function makeIncidentSlug(args: IncidentSlugInput): string {
  const datePart = isoDate(args.detectedAt);
  const vesselPart = kebab(args.vesselSlug);
  const eventPart = kebab(args.eventType);
  const zonePart = args.zoneCode ? `-${kebab(args.zoneCode)}` : "";
  return `${datePart}-${vesselPart}-${eventPart}${zonePart}`;
}
