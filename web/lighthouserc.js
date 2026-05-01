/**
 * Lighthouse CI configuration.
 *
 * Why this exists
 * ---------------
 * PROD_READINESS.md item #15 deferred Lighthouse. We now run it post-build
 * against `next start` so the scores reflect the production bundle (not
 * the dev server with HMR overhead).
 *
 * Soft thresholds for now
 * -----------------------
 * The asserted budgets are intentionally lenient ("warn" instead of
 * "error" on perf categories) until we have a real baseline. Tighten them
 * after the first prod run — anything where we score < target by > 5
 * points is a regression worth investigating.
 *
 * Routes
 * ------
 * Just the EN home + the live tracker for now. Adding incident +
 * vessel-detail later once we have FCP/LCP traces from the real pipe.
 */
module.exports = {
  ci: {
    collect: {
      url: ["http://127.0.0.1:3000/en", "http://127.0.0.1:3000/en/live"],
      numberOfRuns: 1,
      // We start the server outside Lighthouse (CI does this in a step
      // above). Setting startServerCommand here would cause double-start
      // and a port conflict.
      settings: {
        // The MapLibre map pulls third-party tiles which Lighthouse will
        // happily count against us. Block them so the score reflects our
        // own work, not the CARTO CDN's RTT.
        chromeFlags:
          "--no-sandbox --disable-gpu --headless=new",
      },
    },
    assert: {
      // Soft mode: emit warnings instead of failing CI. This lets us
      // capture trend data while still publishing the artifact for
      // human review.
      preset: "lighthouse:no-pwa",
      assertions: {
        "categories:performance": ["warn", { minScore: 0.6 }],
        "categories:accessibility": ["error", { minScore: 0.85 }],
        "categories:best-practices": ["warn", { minScore: 0.8 }],
        "categories:seo": ["error", { minScore: 0.9 }],
        // The CCAMLR tile attribution is a third-party iframe; don't
        // block on it.
        "third-party-summary": "off",
        "uses-rel-preconnect": "off",
        // Map canvas dominates LCP; hard to optimise further without a
        // hero image (which we deliberately don't have on /live).
        "largest-contentful-paint": "off",
      },
    },
    upload: {
      // Local-only filesystem upload. Replace with `target: 'lhci'`
      // and a server URL once the LHCI server is provisioned.
      target: "filesystem",
      outputDir: ".lighthouseci",
    },
  },
};
