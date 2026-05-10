import { describe, expect, it } from "vitest";
import {
  AT_RISK_SEVERITIES,
  applyFilter,
  countBySeverity,
  sortBySeverity,
  type FleetBucket,
} from "@/lib/fleet-filtering";
import type { VesselSummary } from "@/lib/krill-watch";

const FIXED_NOW = Date.parse("2026-05-10T12:00:00Z");
const ONE_HOUR_AGO = new Date(FIXED_NOW - 60 * 60 * 1000).toISOString();
const TWO_DAYS_AGO = new Date(FIXED_NOW - 48 * 60 * 60 * 1000).toISOString();

function makeVessel(overrides: Partial<VesselSummary> = {}): VesselSummary {
  return {
    slug: "antarctic_endurance",
    name: "Antarctic Endurance",
    mmsi: "257400000",
    imo: "9827891",
    flag: "NOR",
    severity: "NORMAL",
    current_zones: [],
    last_position: null,
    last_seen: ONE_HOUR_AGO,
    friendly: false,
    position_source: "ais",
    ...overrides,
  };
}

describe("AT_RISK_SEVERITIES", () => {
  it("includes the three escalation tiers and nothing else", () => {
    expect(AT_RISK_SEVERITIES.has("CRITICAL")).toBe(true);
    expect(AT_RISK_SEVERITIES.has("SUSPICIOUS")).toBe(true);
    expect(AT_RISK_SEVERITIES.has("WATCH")).toBe(true);
    expect(AT_RISK_SEVERITIES.has("NORMAL")).toBe(false);
    expect(AT_RISK_SEVERITIES.has("CPWF")).toBe(false);
    expect(AT_RISK_SEVERITIES.has("UNKNOWN")).toBe(false);
  });
});

describe("applyFilter — bucket: all", () => {
  it("returns every vessel when text is empty", () => {
    const fleet = [
      makeVessel({ slug: "a", severity: "CRITICAL" }),
      makeVessel({ slug: "b", severity: "NORMAL" }),
      makeVessel({ slug: "c", severity: "CPWF" }),
    ];
    const out = applyFilter(fleet, { text: "", bucket: "all" }, FIXED_NOW);
    expect(out).toHaveLength(3);
  });
});

describe("applyFilter — bucket: at-risk", () => {
  it("keeps CRITICAL/SUSPICIOUS/WATCH and drops the rest", () => {
    const fleet = [
      makeVessel({ slug: "crit", severity: "CRITICAL" }),
      makeVessel({ slug: "susp", severity: "SUSPICIOUS" }),
      makeVessel({ slug: "watch", severity: "WATCH" }),
      makeVessel({ slug: "norm", severity: "NORMAL" }),
      makeVessel({ slug: "cpwf", severity: "CPWF" }),
    ];
    const out = applyFilter(fleet, { text: "", bucket: "at-risk" }, FIXED_NOW);
    expect(out.map((v) => v.slug).sort()).toEqual(["crit", "susp", "watch"]);
  });
});

describe("applyFilter — bucket: live", () => {
  it("keeps vessels seen within 24h, drops stale and never-seen", () => {
    const fleet = [
      makeVessel({ slug: "fresh", last_seen: ONE_HOUR_AGO }),
      makeVessel({ slug: "stale", last_seen: TWO_DAYS_AGO }),
      makeVessel({ slug: "never", last_seen: null }),
    ];
    const out = applyFilter(fleet, { text: "", bucket: "live" }, FIXED_NOW);
    expect(out.map((v) => v.slug)).toEqual(["fresh"]);
  });

  it("drops vessels with non-parseable timestamps", () => {
    const fleet = [
      makeVessel({ slug: "fresh", last_seen: ONE_HOUR_AGO }),
      makeVessel({ slug: "junk", last_seen: "not-a-date" }),
    ];
    const out = applyFilter(fleet, { text: "", bucket: "live" }, FIXED_NOW);
    expect(out.map((v) => v.slug)).toEqual(["fresh"]);
  });
});

describe("applyFilter — bucket: in-mpa", () => {
  it("keeps vessels currently inside an MPA-prefixed zone", () => {
    const fleet = [
      makeVessel({ slug: "in", current_zones: ["MPA-SOISS"] }),
      makeVessel({ slug: "out", current_zones: ["CCAMLR-48.1"] }),
      makeVessel({ slug: "no-zones", current_zones: [] }),
    ];
    const out = applyFilter(fleet, { text: "", bucket: "in-mpa" }, FIXED_NOW);
    expect(out.map((v) => v.slug)).toEqual(["in"]);
  });
});

describe("applyFilter — text search", () => {
  it("matches case-insensitively across name, IMO, MMSI, flag, and slug", () => {
    const fleet = [
      makeVessel({
        slug: "antarctic_endurance",
        name: "Antarctic Endurance",
        imo: "9827891",
        mmsi: "257400000",
        flag: "NOR",
      }),
      makeVessel({
        slug: "sejong",
        name: "Sejong",
        imo: "9876543",
        mmsi: "440123456",
        flag: "KOR",
      }),
      makeVessel({
        slug: "long_fa",
        name: "Long Fa",
        imo: "9111222",
        mmsi: "412333444",
        flag: "CHN",
      }),
    ];
    expect(
      applyFilter(fleet, { text: "endurance", bucket: "all" }, FIXED_NOW).map((v) => v.slug),
    ).toEqual(["antarctic_endurance"]);
    expect(
      applyFilter(fleet, { text: "9827891", bucket: "all" }, FIXED_NOW).map((v) => v.slug),
    ).toEqual(["antarctic_endurance"]);
    expect(
      applyFilter(fleet, { text: "kor", bucket: "all" }, FIXED_NOW).map((v) => v.slug),
    ).toEqual(["sejong"]);
    expect(
      applyFilter(fleet, { text: "440", bucket: "all" }, FIXED_NOW).map((v) => v.slug),
    ).toEqual(["sejong"]);
    expect(
      applyFilter(fleet, { text: "long_fa", bucket: "all" }, FIXED_NOW).map((v) => v.slug),
    ).toEqual(["long_fa"]);
  });

  it("trims whitespace and is composable with the bucket filter", () => {
    const fleet = [
      makeVessel({ slug: "endurance", name: "Antarctic Endurance", severity: "CRITICAL" }),
      makeVessel({ slug: "sea", name: "Antarctic Sea", severity: "NORMAL" }),
    ];
    const out = applyFilter(
      fleet,
      { text: "  Antarctic  ", bucket: "at-risk" satisfies FleetBucket },
      FIXED_NOW,
    );
    expect(out.map((v) => v.slug)).toEqual(["endurance"]);
  });
});

describe("sortBySeverity", () => {
  it("orders by severity rank then alphabetically by name within a tier", () => {
    const fleet = [
      makeVessel({ slug: "z-norm", name: "Zeta Vessel", severity: "NORMAL" }),
      makeVessel({ slug: "a-crit", name: "Alpha Vessel", severity: "CRITICAL" }),
      makeVessel({ slug: "b-crit", name: "Beta Vessel", severity: "CRITICAL" }),
      makeVessel({ slug: "x-watch", name: "Xeno Vessel", severity: "WATCH" }),
      makeVessel({ slug: "y-cpwf", name: "Yankee Vessel", severity: "CPWF" }),
      makeVessel({ slug: "u-unknown", name: "Unknown Vessel", severity: "" }),
    ];
    const out = sortBySeverity(fleet);
    expect(out.map((v) => v.slug)).toEqual([
      "a-crit",
      "b-crit",
      "x-watch",
      "y-cpwf",
      "z-norm",
      "u-unknown",
    ]);
  });

  it("does not mutate the input array", () => {
    const fleet = [
      makeVessel({ slug: "norm", severity: "NORMAL" }),
      makeVessel({ slug: "crit", severity: "CRITICAL" }),
    ];
    const original = [...fleet];
    sortBySeverity(fleet);
    expect(fleet).toEqual(original);
  });
});

describe("countBySeverity", () => {
  it("returns counts seeded with all six known buckets at zero", () => {
    const out = countBySeverity([]);
    expect(out).toEqual({
      CRITICAL: 0,
      SUSPICIOUS: 0,
      WATCH: 0,
      CPWF: 0,
      NORMAL: 0,
      UNKNOWN: 0,
    });
  });

  it("counts each known severity and folds empty severity under UNKNOWN", () => {
    const fleet = [
      makeVessel({ slug: "a", severity: "CRITICAL" }),
      makeVessel({ slug: "b", severity: "CRITICAL" }),
      makeVessel({ slug: "c", severity: "WATCH" }),
      makeVessel({ slug: "d", severity: "" }),
    ];
    const out = countBySeverity(fleet);
    expect(out.CRITICAL).toBe(2);
    expect(out.WATCH).toBe(1);
    expect(out.UNKNOWN).toBe(1);
    expect(out.NORMAL).toBe(0);
  });
});
