// Next.js instrumentation hook — runs ONCE per runtime when the server
// starts. We use it to register Sentry early (before any user code can
// throw) on both the Node and Edge runtimes. The hook is the official
// way to wire instrumentation since Next 13.4 / 15.x.
//
// The two `await import` calls let Next tree-shake away the SDK in the
// runtime that doesn't apply.

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Forward server-side errors to the same Sentry init as the rest of the
// runtime. Without this, Next 15 swallows render errors from server
// components before our config ever sees them. The signature matches
// Next 15's `onRequestError` hook — `@sentry/nextjs` exposes a helper
// (`captureRequestError`) that re-shapes the payload internally.
export const onRequestError = async (
  ...args: Parameters<
    NonNullable<
      typeof import("@sentry/nextjs")["captureRequestError"]
    >
  >
) => {
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
