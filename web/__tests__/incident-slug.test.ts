import { describe, expect, it } from "vitest";
import { makeIncidentSlug } from "@/lib/incident-slug";

describe("makeIncidentSlug", () => {
  it("produces the canonical date-vessel-event-zone format", () => {
    const slug = makeIncidentSlug({
      vesselSlug: "antarctic_endurance",
      eventType: "ZONE_ENTERED",
      zoneCode: "CCAMLR-48.1",
      detectedAt: "2026-04-28T22:29:00Z",
    });
    expect(slug).toBe("2026-04-28-antarctic-endurance-zone-entered-ccamlr-48-1");
  });

  it("omits the trailing zone segment when zoneCode is null", () => {
    const slug = makeIncidentSlug({
      vesselSlug: "antarctic_endurance",
      eventType: "AIS_GAP_OPENED",
      zoneCode: null,
      detectedAt: "2026-04-28T00:00:00Z",
    });
    expect(slug).toBe("2026-04-28-antarctic-endurance-ais-gap-opened");
  });

  it("is idempotent: identical inputs return identical output", () => {
    const args = {
      vesselSlug: "saga_sea",
      eventType: "SEVERITY_CHANGED" as const,
      zoneCode: "MPA-SOISS",
      detectedAt: new Date("2026-05-01T08:00:00Z"),
    };
    expect(makeIncidentSlug(args)).toBe(makeIncidentSlug(args));
  });

  it("accepts a Date object equivalently to an ISO string", () => {
    const fromIso = makeIncidentSlug({
      vesselSlug: "sejong",
      eventType: "ZONE_ENTERED",
      zoneCode: "MPA-SOISS",
      detectedAt: "2026-05-10T12:00:00Z",
    });
    const fromDate = makeIncidentSlug({
      vesselSlug: "sejong",
      eventType: "ZONE_ENTERED",
      zoneCode: "MPA-SOISS",
      detectedAt: new Date("2026-05-10T12:00:00Z"),
    });
    expect(fromIso).toBe(fromDate);
  });

  it("falls back to a 0000-00-00 date prefix when the input date is junk", () => {
    const slug = makeIncidentSlug({
      vesselSlug: "antarctic_endurance",
      eventType: "ZONE_ENTERED",
      zoneCode: "CCAMLR-48.1",
      detectedAt: "not-a-date",
    });
    expect(slug.startsWith("0000-00-00-")).toBe(true);
  });

  it("kebab-cases vessel slugs and zone codes uniformly", () => {
    expect(
      makeIncidentSlug({
        vesselSlug: "Long Fa",
        eventType: "ZONE_ENTERED",
        zoneCode: "CCAMLR.48.2",
        detectedAt: "2026-05-10T00:00:00Z",
      }),
    ).toBe("2026-05-10-long-fa-zone-entered-ccamlr-48-2");
  });

  it("collapses runs of separators and strips leading/trailing hyphens", () => {
    expect(
      makeIncidentSlug({
        vesselSlug: "  __vessel__one__  ",
        eventType: "ZONE_ENTERED",
        zoneCode: "...zone...",
        detectedAt: "2026-05-10T00:00:00Z",
      }),
    ).toBe("2026-05-10-vessel-one-zone-entered-zone");
  });
});
