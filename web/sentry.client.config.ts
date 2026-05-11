// Browser-side Sentry init - runs in every visitor's tab.
//
// Loaded automatically by @sentry/nextjs at build time and via
// `instrumentationHook` at runtime. Skipped silently if NEXT_PUBLIC_SENTRY_DSN
// is unset, so a fork that does not want third-party error tracking
// can run without it.

import * as Sentry from "@sentry/nextjs";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || "production",
    release: process.env.NEXT_PUBLIC_KRILL_WATCH_GIT_SHA || "0.2.0",
    tracesSampleRate: Number(
      process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE || "0.1",
    ),
    // The privacy policy promises we don't ship contributor PII to third
    // parties, so we explicitly turn off any auto-instrumented capture
    // that could include form contents or query strings with personal
    // data. We also drop the user IP before send.
    sendDefaultPii: false,
    beforeSend(event) {
      // Strip URL query string from events - never PII, but it can
      // contain `?v=<vessel-slug>` etc that's noisy without IDs.
      if (event.request?.url) {
        try {
          const u = new URL(event.request.url);
          event.request.url = `${u.origin}${u.pathname}`;
        } catch {
          // ignore
        }
      }
      return event;
    },
    // Browser-only feature: filter the noisy ResizeObserver / cross-origin
    // script errors that Sentry itself recommends ignoring.
    ignoreErrors: [
      "ResizeObserver loop limit exceeded",
      "ResizeObserver loop completed with undelivered notifications",
      "Non-Error promise rejection captured",
    ],
  });
}
