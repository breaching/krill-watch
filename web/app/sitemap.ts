import type { MetadataRoute } from "next";
import { LOCALES } from "@/lib/i18n";
import { CAMPAIGN_SLUGS } from "@/lib/campaigns";
import { VESSELS } from "@/data/vessels";
import { fetchIncidentsList } from "@/lib/incidents";
import { slugify } from "@/lib/utils";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://krill-free.org"
).replace(/\/+$/, "");

// Generated dynamically: each request hits the OSINT API for the current
// auto-incident roster. We cache for an hour via Next's `revalidate` —
// fresh enough for a cron-driven crawler, cheap enough that a hostile
// crawler can't flood the upstream.
export const revalidate = 3600;

type SitemapEntry = MetadataRoute.Sitemap[number];

function localised(
  path: string,
  changeFrequency: SitemapEntry["changeFrequency"] = "weekly",
  priority = 0.5,
): SitemapEntry[] {
  // Each public route exists in fr + en. The fr URL is canonical for the
  // x-default; alternates are emitted via the `alternates.languages` field
  // so Google reads them as the same page in two locales.
  return LOCALES.map((locale) => ({
    url: `${SITE_URL}/${locale}${path}`,
    lastModified: new Date(),
    changeFrequency,
    priority,
    alternates: {
      languages: Object.fromEntries(
        LOCALES.map((l) => [l, `${SITE_URL}/${l}${path}`]),
      ),
    },
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const out: MetadataRoute.Sitemap = [];

  // Root + each locale homepage (highest priority).
  out.push({
    url: SITE_URL,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 1.0,
  });
  out.push(...localised("", "daily", 1.0));

  // Static editorial routes.
  out.push(...localised("/about", "monthly", 0.7));
  out.push(...localised("/live", "hourly", 0.9));
  out.push(...localised("/vessels", "daily", 0.9));
  out.push(...localised("/transhipments", "daily", 0.6));
  out.push(...localised("/digest", "weekly", 0.6));
  out.push(...localised("/contribuer", "monthly", 0.5));
  // Legal pages — required for trust + RGPD audit. Low priority for SEO
  // but Google does want to see them on every site.
  out.push(...localised("/privacy", "monthly", 0.3));
  out.push(...localised("/terms", "monthly", 0.3));
  out.push(...localised("/legal", "monthly", 0.3));

  // One hub per campaign.
  out.push(...localised("/campagnes", "weekly", 0.7));
  for (const slug of CAMPAIGN_SLUGS) {
    out.push(...localised(`/campagnes/${slug}`, "weekly", 0.8));
  }

  // One detail page per static vessel (high SEO value — journalists will
  // search by vessel name and we want our dossier page to be the answer).
  for (const v of VESSELS) {
    out.push(...localised(`/vessels/${slugify(v.name)}`, "daily", 0.8));
  }

  // Auto-generated incident pages. These are the killer SEO asset of the
  // project — every protected-zone breach gets its own permalink. Best
  // effort: if the API is unreachable we just emit the rest of the
  // sitemap rather than failing the route.
  try {
    const incidents = await fetchIncidentsList(500);
    for (const incident of incidents) {
      out.push(...localised(`/incident/${incident.slug}`, "weekly", 0.7));
    }
  } catch {
    // Silent: we'd rather ship a partial sitemap than a 500.
  }

  return out;
}
