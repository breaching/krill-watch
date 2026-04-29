import { ImageResponse } from "next/og";
import { fetchVesselSummaries } from "@/lib/krill-watch";
import {
  OG_HEIGHT,
  OG_WIDTH,
  renderFallbackOg,
  renderVesselOg,
} from "@/lib/og-image-renderer";

export const runtime = "edge";
export const revalidate = 3600;

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const url = new URL(request.url);
  const localeParam = url.searchParams.get("locale");
  const locale = localeParam === "fr" ? "fr" : "en";

  const vessels = await fetchVesselSummaries();
  const vessel = vessels.find((v) => v.slug === slug);

  const tree = vessel ? renderVesselOg(vessel, locale) : renderFallbackOg();

  return new ImageResponse(tree, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    headers: {
      "cache-control": vessel
        ? "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
        : "public, max-age=60",
    },
  });
}
