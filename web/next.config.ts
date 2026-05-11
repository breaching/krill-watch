import type { NextConfig } from "next";
import path from "node:path";
import { withSentryConfig } from "@sentry/nextjs";
import nextBundleAnalyzer from "@next/bundle-analyzer";

// Bundle analyzer: enable with `ANALYZE=true npm run build`. Drops
// HTML reports under `.next/analyze/`. Off by default so normal CI
// builds aren't slowed down by the size of the report files.
const withBundleAnalyzer = nextBundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Pin Turbopack workspace root to web/ - the parent repo also has a
  // package.json (root launcher), which would otherwise trip auto-detection.
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Remote hosts allowed for `next/image`. Currently Wikimedia thumbnails
  // (operator background section). Anything else still works via plain
  // `<img>` since the Image component is opt-in.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/**" },
      { protocol: "https", hostname: "commons.wikimedia.org", pathname: "/**" },
    ],
    // Allow next/image to consume our own /api/og/* endpoints with the
    // ?locale=… query string. Required from Next 16 onward; quiets the
    // dev-time warning today.
    localPatterns: [
      { pathname: "/api/og/**", search: "" },
      { pathname: "/api/og/**", search: "?locale=fr" },
      { pathname: "/api/og/**", search: "?locale=en" },
      { pathname: "/krill-wars-poster.jpg", search: "" },
    ],
  },
};

// `withSentryConfig` wires source-map upload + tunnels around ad-blockers.
// We only enable the wrapper when SENTRY_AUTH_TOKEN is present, otherwise
// builds in dev / forks-without-Sentry would fail with "missing token".
const sentryEnabled = !!process.env.SENTRY_AUTH_TOKEN;
const sentryOptions = {
  org: process.env.SENTRY_ORG || "krill-watch",
  project: process.env.SENTRY_PROJECT || "krill-watch-web",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // Tunnel client-side events through /monitoring to defeat ad-blockers
  // that drop requests to sentry.io directly.
  tunnelRoute: "/monitoring",
  // Suppress noisy "no source maps uploaded" logs when running locally.
  silent: !process.env.CI,
  // Never gate the build on a Sentry CLI failure - we'd rather ship a
  // deploy with no source maps than fail CI on an upstream blip.
  errorHandler: (err: Error) => {
    // eslint-disable-next-line no-console
    console.warn("[sentry] non-fatal:", err.message);
  },
};

// Compose the wrappers: bundle analyzer is the outer layer (just adds
// optional reporting), Sentry is the inner one (rewrites the build).
const composed = sentryEnabled ? withSentryConfig(config, sentryOptions) : config;
export default withBundleAnalyzer(composed);
