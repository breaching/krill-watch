import { ImageResponse } from "next/og";
import { fetchIncident } from "@/lib/incidents";
import {
  OG_HEIGHT,
  OG_WIDTH,
  renderFallbackOg,
  renderIncidentOg,
} from "@/lib/og-image-renderer";

// Edge runtime keeps cold-start low and lets Next.js cache the response
// at the edge. Satori is bundled into the edge build automatically.
export const runtime = "edge";
// 1 hour soft cache - incidents are immutable once detected, but the OG
// preview gets refreshed if the incident row is later corrected.
export const revalidate = 3600;

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const url = new URL(request.url);
  const localeParam = url.searchParams.get("locale");
  const locale = localeParam === "fr" ? "fr" : "en";

  const incident = await fetchIncident(slug);

  const tree = incident
    ? renderIncidentOg(incident, locale)
    : renderFallbackOg();

  return new ImageResponse(tree, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    headers: {
      "cache-control": incident
        ? "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
        : "public, max-age=60",
    },
  });
}
