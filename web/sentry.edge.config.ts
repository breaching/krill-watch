// Edge-runtime Sentry init - applies to middleware.ts and any route that
// opts into the edge runtime. The middleware itself doesn't currently
// throw (it just sets headers), but having this in place means a future
// edge-only route inherits error tracking automatically.

import * as Sentry from "@sentry/nextjs";

const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || "production",
    release: process.env.KRILL_WATCH_GIT_SHA || "0.2.0",
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE || "0.1"),
    sendDefaultPii: false,
  });
}
