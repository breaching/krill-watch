import { describe, expect, it } from "vitest";
import {
  buildIncidentHeadline,
  formatDetectedAt,
  type Incident,
} from "@/lib/incidents";

function incident(over: Partial<Incident> = {}): Incident {
  return {
    slug: "2026-05-01-antarctic-endurance-zone-entered-48-1",
    detectedAt: "2026-05-01T14:00:00.000Z",
    vessel: { slug: "antarctic_endurance", name: "Antarctic Endurance", flag: "NO" },
    eventType: "ZONE_ENTERED",
    zoneCode: "48.1",
    severity: "CRITICAL",
    score: 0.83,
    position: { lat: -53.96, lon: -36.72 },
    details: {},
    sources: [],
    campaignSlug: "krill",
    ...over,
  };
}

describe("buildIncidentHeadline - ZONE_ENTERED", () => {
  it("formats a CCAMLR subarea zone code in English", () => {
    expect(buildIncidentHeadline(incident(), "en")).toBe(
      "Antarctic Endurance entered CCAMLR Subarea 48.1",
    );
  });

  it("formats a CCAMLR subarea zone code in French", () => {
    expect(buildIncidentHeadline(incident(), "fr")).toBe(
      "Antarctic Endurance est entré dans la sous-zone CCAMLR 48.1",
    );
  });

  it("uses the localised label for known maritime-zone codes", () => {
    const i = incident({ zoneCode: "GMR-Galapagos" });
    expect(buildIncidentHeadline(i, "en")).toBe(
      "Antarctic Endurance entered the Galápagos Marine Reserve",
    );
    expect(buildIncidentHeadline(i, "fr")).toBe(
      "Antarctic Endurance est entré dans la Réserve marine des Galápagos",
    );
  });

  it("falls back to a generic phrase when zoneCode is null", () => {
    const i = incident({ zoneCode: null });
    expect(buildIncidentHeadline(i, "en")).toBe(
      "Antarctic Endurance entered protected waters",
    );
    expect(buildIncidentHeadline(i, "fr")).toBe(
      "Antarctic Endurance est entré en zone protégée",
    );
  });

  it("falls back to the raw zone code when no localised label matches", () => {
    const i = incident({ zoneCode: "EEZ-XYZ" });
    expect(buildIncidentHeadline(i, "en")).toContain("EEZ-XYZ");
  });
});

describe("buildIncidentHeadline - AIS_GAP_OPENED", () => {
  it("adds the gap duration when details.gap_hours is present", () => {
    const i = incident({
      eventType: "AIS_GAP_OPENED",
      details: { gap_hours: 18 },
      zoneCode: "48.1",
    });
    expect(buildIncidentHeadline(i, "en")).toBe(
      "Antarctic Endurance went dark in CCAMLR Subarea 48.1 for 18 h",
    );
    expect(buildIncidentHeadline(i, "fr")).toBe(
      "Antarctic Endurance a coupé son AIS dans la sous-zone CCAMLR 48.1 pendant 18 h",
    );
  });

  it("drops the duration when gap_hours is missing or non-positive", () => {
    const i = incident({
      eventType: "AIS_GAP_OPENED",
      details: {},
      zoneCode: null,
    });
    expect(buildIncidentHeadline(i, "en")).toBe("Antarctic Endurance went dark");
    expect(buildIncidentHeadline(i, "fr")).toBe(
      "Antarctic Endurance a coupé son AIS",
    );
  });

  it("rounds fractional gap_hours to the nearest hour", () => {
    const i = incident({
      eventType: "AIS_GAP_OPENED",
      details: { gap_hours: 6.4 },
      zoneCode: null,
    });
    expect(buildIncidentHeadline(i, "en")).toContain("for 6 h");
  });
});

describe("buildIncidentHeadline - TRANSHIPMENT_DETECTED", () => {
  it("names the partner when details.partner_name is set", () => {
    const i = incident({
      eventType: "TRANSHIPMENT_DETECTED",
      details: { partner_name: "MV Reefer One" },
    });
    expect(buildIncidentHeadline(i, "en")).toBe(
      "Suspected at-sea transhipment between Antarctic Endurance and MV Reefer One",
    );
    expect(buildIncidentHeadline(i, "fr")).toBe(
      "Transbordement suspecté en mer entre Antarctic Endurance et MV Reefer One",
    );
  });

  it("omits the partner clause when the field is missing or blank", () => {
    const i = incident({
      eventType: "TRANSHIPMENT_DETECTED",
      details: { partner_name: "   " },
    });
    expect(buildIncidentHeadline(i, "en")).toBe(
      "Suspected at-sea transhipment by Antarctic Endurance",
    );
    expect(buildIncidentHeadline(i, "fr")).toBe(
      "Transbordement suspecté par Antarctic Endurance",
    );
  });
});

describe("buildIncidentHeadline - SEVERITY_CHANGED", () => {
  it("surfaces the new severity", () => {
    const i = incident({ eventType: "SEVERITY_CHANGED", severity: "SUSPICIOUS" });
    expect(buildIncidentHeadline(i, "en")).toBe(
      "Antarctic Endurance severity raised to SUSPICIOUS",
    );
    expect(buildIncidentHeadline(i, "fr")).toBe(
      "Antarctic Endurance reclassé en SUSPICIOUS",
    );
  });
});

describe("formatDetectedAt", () => {
  it("renders the timestamp in UTC regardless of host timezone", () => {
    expect(formatDetectedAt("2026-05-01T14:00:00.000Z", "en")).toBe(
      "2026-05-01 14:00 UTC",
    );
    expect(formatDetectedAt("2026-05-01T14:00:00.000Z", "fr")).toBe(
      "2026-05-01 à 14:00 UTC",
    );
  });

  it("returns the input unchanged when it is unparseable", () => {
    expect(formatDetectedAt("not-a-date", "en")).toBe("not-a-date");
  });
});
