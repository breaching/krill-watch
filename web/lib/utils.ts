export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function slugify(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
}

/**
 * @deprecated Use `<Flag code={...} />` from `@/components/Flag` instead.
 * Emoji-based flags don't render reliably on Windows. Kept only for legacy callers.
 */
export function flagEmoji(country: string): string {
  if (country.length !== 2) return "🏳️";
  const codePoints = country
    .toUpperCase()
    .split("")
    .map((c) => 0x1f1e6 + c.charCodeAt(0) - "A".charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

export type EventType =
  | "ZONE_ENTERED"
  | "ZONE_LEFT"
  | "AIS_GAP_OPENED"
  | "AIS_GAP_CLOSED"
  | "AIS_SEEN"
  | "SEVERITY_CHANGED";

export function eventTone(eventType: string): "danger" | "warn" | "good" | "info" {
  switch (eventType) {
    case "ZONE_ENTERED":
      return "danger";
    case "SEVERITY_CHANGED":
      return "warn";
    case "AIS_GAP_OPENED":
      return "warn";
    case "ZONE_LEFT":
      return "good";
    case "AIS_GAP_CLOSED":
    case "AIS_SEEN":
      return "info";
    default:
      return "info";
  }
}
