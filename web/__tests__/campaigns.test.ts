import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_SLUGS,
  CAMPAIGNS,
  getCampaign,
  getCampaignVessels,
  isCampaignSlug,
} from "@/lib/campaigns";
import type { VesselSummary } from "@/lib/krill-watch";

function vessel(slug: string, flag: string | null): VesselSummary {
  return {
    slug,
    name: slug,
    mmsi: null,
    imo: null,
    flag,
    severity: "NORMAL",
    current_zones: [],
    last_position: null,
    last_seen: null,
    friendly: false,
  };
}

describe("CAMPAIGN_SLUGS / CAMPAIGNS", () => {
  it("exports the four campaign slugs the UI surfaces under /campagnes", () => {
    expect(CAMPAIGN_SLUGS).toEqual(["krill", "whaling", "galapagos", "west-africa"]);
  });

  it("registers a campaign descriptor for every slug", () => {
    for (const slug of CAMPAIGN_SLUGS) {
      expect(CAMPAIGNS[slug]).toMatchObject({ slug });
      expect(CAMPAIGNS[slug].primaryColor).toMatch(/^#/);
      expect(CAMPAIGNS[slug].bgGradient).toContain("linear-gradient");
    }
  });
});

describe("isCampaignSlug", () => {
  it("accepts the four registered slugs", () => {
    for (const slug of CAMPAIGN_SLUGS) {
      expect(isCampaignSlug(slug)).toBe(true);
    }
  });

  it("rejects unrelated strings", () => {
    expect(isCampaignSlug("Krill")).toBe(false); // case sensitive
    expect(isCampaignSlug("transhipments")).toBe(false);
    expect(isCampaignSlug("")).toBe(false);
  });
});

describe("getCampaign", () => {
  it("returns the descriptor for a known slug", () => {
    expect(getCampaign("krill")?.slug).toBe("krill");
  });

  it("returns null for an unknown slug", () => {
    expect(getCampaign("garbage")).toBeNull();
    expect(getCampaign("")).toBeNull();
  });
});

describe("getCampaignVessels", () => {
  const fleet: VesselSummary[] = [
    vessel("antarctic_endurance", "NO"),
    vessel("antarctic_sea", "NO"),
    vessel("saga_sea", "NO"),
    vessel("kangei_maru", "JP"),
    vessel("hvalur_8", "IS"),
    vessel("lurong_yuanyu_956", "CN"),
    vessel("antarctic_provider", "NO"),
    vessel("mv_bandero", null),
    vessel("ru_vessel", "RU"),
  ];

  it("filters by explicit slug list (krill)", () => {
    const result = getCampaignVessels("krill", fleet);
    expect(result.map((v) => v.slug).sort()).toEqual(
      [
        "antarctic_endurance",
        "antarctic_provider",
        "antarctic_sea",
        "mv_bandero",
        "saga_sea",
      ].sort(),
    );
    // Other CN/RU vessels must not bleed in through a flag fallback.
    expect(result.some((v) => v.slug === "lurong_yuanyu_956")).toBe(false);
  });

  it("filters by explicit slug list (whaling)", () => {
    const result = getCampaignVessels("whaling", fleet);
    expect(result.map((v) => v.slug).sort()).toEqual(
      ["hvalur_8", "kangei_maru"].sort(),
    );
  });

  it("filters by flag list (galapagos = CN)", () => {
    const result = getCampaignVessels("galapagos", fleet);
    expect(result.map((v) => v.slug)).toEqual(["lurong_yuanyu_956"]);
  });

  it("filters by flag list (west-africa = CN + RU) with case-insensitive flag matching", () => {
    const fleetWithLowerCaseFlag: VesselSummary[] = [
      ...fleet,
      vessel("mixed_case_flag", "cn"),
    ];
    const result = getCampaignVessels("west-africa", fleetWithLowerCaseFlag);
    expect(result.map((v) => v.slug).sort()).toEqual(
      ["lurong_yuanyu_956", "mixed_case_flag", "ru_vessel"].sort(),
    );
  });

  it("returns an empty array when the fleet has no matches", () => {
    expect(getCampaignVessels("galapagos", [vessel("not_chinese", "FR")])).toEqual([]);
  });

  it("skips vessels with a null flag when filtering by flag list", () => {
    expect(
      getCampaignVessels("galapagos", [vessel("no_flag", null)]),
    ).toEqual([]);
  });
});
