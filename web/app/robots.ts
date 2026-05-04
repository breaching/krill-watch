import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ||
  "https://krill-free.org";

// Public crawling policy. We *want* journalists' search engines to find
// /incident/<slug> pages so the OSINT viralisation loop works — that's
// the whole point of automatically generating those pages. We disallow:
// - /api/* — backend routes that serve JSON, no SEO value, occasional
//   401/429 responses.
// - /_next/* — framework internals.
// - /api/og/* — same as /api/* but explicitly called out for clarity.
//
// `crawlDelay` is a hint, not a hard cap; the rate limiter handles abuse.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/_next/"],
        crawlDelay: 5,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
