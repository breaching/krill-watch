"use client";

// Global error boundary — fires when a server component or client
// component throws inside the rendering tree. Next mandates this be a
// CLIENT component (it owns the reset() function that re-renders the
// segment).
//
// We deliberately do NOT show stack traces or error messages here.
// That data lands in Sentry; the visitor sees a brand-aligned "we
// caught a bug, we're on it" page with a way out.

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // Log to console in dev so the developer can debug; Sentry already
  // captures via instrumentation.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.error(error);
    }
  }, [error]);

  // Server components don't get our `headers()`-derived locale here, so
  // we fall back to the URL path for the user-facing copy.
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  const isFr = !path.startsWith("/en");

  const t = isFr
    ? {
        kicker: "500",
        title: "Quelque chose s'est cassé",
        body:
          "Une erreur s'est produite côté serveur. Elle a été remontée à notre suivi d'erreurs — on regarde.",
        retry: "Réessayer",
        home: "← Retour à l'accueil",
        ref: "Référence d'erreur :",
      }
    : {
        kicker: "500",
        title: "Something broke",
        body:
          "A server-side error occurred. It's been routed to our error tracking — we're looking at it.",
        retry: "Try again",
        home: "← Back to home",
        ref: "Error reference:",
      };

  return (
    <main className="min-h-[70vh] flex items-center px-5 py-16">
      <div className="max-w-2xl">
        <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-danger)]">
          {t.kicker}
        </p>
        <h1 className="mt-3 text-4xl md:text-6xl font-bold tracking-tight">
          {t.title}
        </h1>
        <p className="mt-4 text-base md:text-lg text-[color:var(--color-text-muted)] leading-relaxed">
          {t.body}
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            onClick={reset}
            className="inline-flex items-center px-4 py-2 rounded-lg bg-[color:var(--color-accent)] text-[#06080d] text-sm font-mono uppercase tracking-wider font-bold hover:bg-[color:var(--color-accent-soft)]"
          >
            {t.retry}
          </button>
          <Link
            href={isFr ? "/fr" : "/en"}
            className="inline-flex items-center px-4 py-2 rounded-lg border border-[color:var(--color-border)] text-sm font-mono uppercase tracking-wider hover:border-[color:var(--color-text-muted)]"
          >
            {t.home}
          </Link>
        </div>

        {error.digest ? (
          <p className="mt-10 text-xs font-mono text-[color:var(--color-text-muted)]">
            {t.ref} <code>{error.digest}</code>
          </p>
        ) : null}
      </div>
    </main>
  );
}
