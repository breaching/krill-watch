// Server-side (Next.js Node runtime) Sentry init.
//
// Catches errors thrown inside server components, route handlers,
// middleware (Node), and API routes. The Edge runtime has its own init
// in `sentry.edge.config.ts`.

import * as Sentry from "@sentry/nextjs";

const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || "production",
    release: process.env.KRILL_WATCH_GIT_SHA || "0.2.0",
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE || "0.1"),
    // Server-side we have access to the request body — we never want it
    // shipped to Sentry (the privacy policy says so).
    sendDefaultPii: false,
    maxBreadcrumbs: 50,
  });
}
