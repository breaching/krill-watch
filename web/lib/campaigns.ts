// Source of truth for the four CPWF campaigns surfaced as
// /[locale]/campagnes/<slug>. Filtering is done on krill-watch's
// VesselSummary so the same registry feeds both the campaign hub and any
// future filter chip in the live cockpit.

import type { VesselSummary } from "@/lib/krill-watch";

export const CAMPAIGN_SLUGS = [
  "krill",
  "whaling",
  "galapagos",
  "west-africa",
] as const;

export type CampaignSlug = (typeof CAMPAIGN_SLUGS)[number];

export type Campaign = {
  slug: CampaignSlug;
  // Filter rules: either an explicit list of vessel slugs OR a list of
  // accepted flag codes. Slugs win when both are set.
  vesselSlugs?: string[];
  vesselFlags?: string[];
  primaryColor: string;
  bgGradient: string;
};

export const CAMPAIGNS: Record<CampaignSlug, Campaign> = {
  krill: {
    slug: "krill",
    vesselSlugs: [
      "antarctic_endurance",
      "antarctic_sea",
      "saga_sea",
      "antarctic_provider",
      "fu_yuan_yu_9199",
      "yongli",
      "mv_bandero",
    ],
    primaryColor: "#ff6b3d",
    bgGradient: "linear-gradient(135deg, #3a2010, #1f1208)",
  },
  whaling: {
    slug: "whaling",
    vesselSlugs: ["kangei_maru", "hvalur_8", "hvalur_9"],
    primaryColor: "#ff3b6b",
    bgGradient: "linear-gradient(135deg, #3a1020, #1f0810)",
  },
  galapagos: {
    slug: "galapagos",
    vesselFlags: ["CN"],
    primaryColor: "#f5b042",
    bgGradient: "linear-gradient(135deg, #1a3010, #0e1d08)",
  },
  "west-africa": {
    slug: "west-africa",
    vesselFlags: ["CN", "RU"],
    primaryColor: "#5ec8ff",
    bgGradient: "linear-gradient(135deg, #10303a, #081d20)",
  },
};

export function isCampaignSlug(value: string): value is CampaignSlug {
  return (CAMPAIGN_SLUGS as readonly string[]).includes(value);
}

export function getCampaign(slug: string): Campaign | null {
  return isCampaignSlug(slug) ? CAMPAIGNS[slug] : null;
}

export function getCampaignVessels(
  slug: CampaignSlug,
  allVessels: VesselSummary[],
): VesselSummary[] {
  const c = CAMPAIGNS[slug];
  if (c.vesselSlugs && c.vesselSlugs.length > 0) {
    const set = new Set(c.vesselSlugs);
    return allVessels.filter((v) => set.has(v.slug));
  }
  if (c.vesselFlags && c.vesselFlags.length > 0) {
    const set = new Set(c.vesselFlags.map((f) => f.toUpperCase()));
    return allVessels.filter(
      (v) => v.flag && set.has(v.flag.toUpperCase()),
    );
  }
  return [];
}
