import { ImageResponse } from "next/og";
import { OG_HEIGHT, OG_WIDTH, renderFallbackOg } from "@/lib/og-image-renderer";

// Generic OG card for share targets that point at the bare site (root,
// digest index, contributor page) - anything that doesn't have its own
// vessel/campaign/incident OG. Edge runtime + 1d cache; the card has no
// dynamic state so we let the CDN do the heavy lifting.
export const runtime = "edge";
export const revalidate = 86400;

export async function GET() {
  return new ImageResponse(renderFallbackOg(), {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    headers: {
      "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
