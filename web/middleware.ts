import { NextRequest, NextResponse } from "next/server";

// ---------- Security headers ---------------------------------------------
//
// Applied to every non-asset response. Aim: B+ on securityheaders.com, no
// silent breakage of the third-party tile / data sources we rely on.
//
// connect-src / img-src includes:
//   - krill-watch's own API (NEXT_PUBLIC_KRILL_WATCH_API)
//   - CARTO basemaps + OSM tiles + ESRI imagery (basemaps.cartocdn.com,
//     tiles.basemaps.cartocdn.com, server.arcgisonline.com)
//   - NASA GIBS satellite tiles (gibs.earthdata.nasa.gov)
//   - flag icons (flagcdn.com)
//
// frame-ancestors 'none' so the page can't be wrapped in an iframe by an
// adversary trying to phish journalists. If we ever add an embeddable
// /embed widget we'll relax this for that subtree.
//
// HSTS is sent only when the request arrived over HTTPS - fly.io's
// upstream sends `x-forwarded-proto: https` once `force_https=true` is on.
// In dev (http://localhost) we skip HSTS so a local typo doesn't poison
// the browser cache.

const KRILL_API = (
  process.env.KRILL_WATCH_API ||
  process.env.NEXT_PUBLIC_KRILL_WATCH_API ||
  ""
).replace(/\/+$/, "");

// We default to a wildcard for tile providers that serve from many
// subdomains. ``upgrade-insecure-requests`` rewrites http:// references to
// https:// in third-party assets.
// Optional analytics endpoint - keeps the CSP narrow when only one
// provider is configured.
const ANALYTICS_SCRIPT_HOSTS: string[] = [
  "https://plausible.io",
  "https://cloud.umami.is",
].filter(Boolean);

const CSP_DIRECTIVES: Record<string, string[]> = {
  "default-src": ["'self'"],
  "script-src": [
    "'self'",
    "'unsafe-inline'",
    "'unsafe-eval'",
    ...ANALYTICS_SCRIPT_HOSTS,
  ],
  "style-src": ["'self'", "'unsafe-inline'"],
  "font-src": ["'self'", "data:"],
  "img-src": [
    "'self'",
    "data:",
    "blob:",
    "https://flagcdn.com",
    "https://*.basemaps.cartocdn.com",
    "https://basemaps.cartocdn.com",
    "https://server.arcgisonline.com",
    "https://gibs.earthdata.nasa.gov",
    "https://*.wikipedia.org",
    "https://upload.wikimedia.org",
    KRILL_API,
  ].filter(Boolean),
  "connect-src": [
    "'self'",
    KRILL_API,
    "https://*.basemaps.cartocdn.com",
    "https://basemaps.cartocdn.com",
    "https://server.arcgisonline.com",
    "https://gibs.earthdata.nasa.gov",
    "https://flagcdn.com",
    "https://www.wikidata.org",
    "https://*.wikipedia.org",
    "https://api.opensanctions.org",
    "https://firms.modaps.eosdis.nasa.gov",
    ...ANALYTICS_SCRIPT_HOSTS,
  ].filter(Boolean),
  "worker-src": ["'self'", "blob:"],
  // YouTube nocookie embeds for the home featured video and per-campaign
  // CPWF support videos. www.youtube.com is included as a fallback in
  // case a nocookie URL ever bounces to the canonical host.
  "frame-src": [
    "'self'",
    "https://www.youtube-nocookie.com",
    "https://www.youtube.com",
  ],
  "frame-ancestors": ["'none'"],
  "form-action": ["'self'"],
  "base-uri": ["'self'"],
  "object-src": ["'none'"],
};

function buildCsp(): string {
  const parts = Object.entries(CSP_DIRECTIVES).map(
    ([k, v]) => `${k} ${v.filter(Boolean).join(" ")}`,
  );
  parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

const SECURITY_HEADERS: Array<[string, string]> = [
  ["Content-Security-Policy", buildCsp()],
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  [
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  ],
  ["X-DNS-Prefetch-Control", "on"],
];

// Skip CSP in development - Next.js' Turbopack HMR uses inline workers,
// blob: URLs and dynamic eval that a strict policy breaks. We still
// emit X-Frame-Options + X-Content-Type-Options + Referrer-Policy in
// dev so basic protections are tested locally; full CSP only in prod.
const IS_DEV = process.env.NODE_ENV !== "production";

// Forward the request pathname to server components via a custom request
// header. Used by app/layout.tsx to set <html lang="..."> based on the
// /[locale] segment, since the root layout lives outside the [locale]
// segment and therefore doesn't get `params.locale` directly.
export function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  for (const [name, value] of SECURITY_HEADERS) {
    // CSP in dev breaks Turbopack HMR - skip it but keep the lighter
    // headers (no-sniff, frame-options, referrer-policy, permissions).
    if (IS_DEV && name === "Content-Security-Policy") continue;
    response.headers.set(name, value);
  }
  // Only send HSTS over real HTTPS so the browser doesn't pin a localhost
  // cert. fly.io / typical reverse proxy sets x-forwarded-proto.
  const proto =
    request.headers.get("x-forwarded-proto") || request.nextUrl.protocol.replace(":", "");
  if (proto === "https") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload",
    );
  }
  return response;
}

export const config = {
  matcher: [
    // Apply to everything except API routes, static assets and the
    // Next.js dev tools paths.
    "/((?!_next/static|_next/image|favicon.ico|api/og).*)",
  ],
};
