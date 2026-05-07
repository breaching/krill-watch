import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Accessibility regression suite — runs axe-core against the routes
// most journalists hit. We deliberately scope to WCAG 2.1 AA (the
// public-sector legal target in the EU) and exclude .maplibregl-* nodes
// because MapLibre's canvas/UI doesn't pass axe's colour-contrast rule
// and we can't fix that upstream — the map is wrapped with proper ARIA
// labels at the container level for screen readers.

const routesToAudit = [
  "/en",
  "/en/about",
  "/en/vessels",
  "/en/campagnes",
  "/en/privacy",
  "/en/terms",
  "/en/legal",
  // Surfaces a journalist actually lands on through the navigation —
  // tip-line, weekly digest archive, transhipment review.
  "/en/contribuer",
  "/en/digest",
  "/en/transhipments",
];

for (const route of routesToAudit) {
  test(`a11y: ${route}`, async ({ page }) => {
    await page.goto(route);
    // Wait for the document + critical resources, but NOT networkidle:
    // the home page embeds a YouTube iframe that streams heartbeats and
    // never lets the network fully settle. `domcontentloaded` plus a
    // brief settle window is enough for axe to scan a hydrated page.
    await page.waitForLoadState("domcontentloaded");
    await page.waitForTimeout(750);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      // MapLibre injects its own controls; their contrast/aria patterns
      // come from upstream and we can't patch them.
      .exclude(".maplibregl-canvas-container")
      .exclude(".maplibregl-ctrl")
      // YouTube embeds (CPWF support video on home + per-campaign hubs)
      // ship their own player markup with axe violations we can't fix
      // upstream — exclude the iframe subtree.
      .exclude("iframe")
      .analyze();

    if (results.violations.length > 0) {
      // Pretty-print so the failed CI run shows the offending rule
      // and the offending nodes, not just "1 violation".
      // eslint-disable-next-line no-console
      console.log(
        results.violations
          .map((v) => `[${v.impact}] ${v.id}: ${v.help}\n  → ${v.nodes.length} node(s)`)
          .join("\n"),
      );
    }
    // Fail on any "serious" or "critical" violation; tolerate minor +
    // moderate so a single tag-soup edge case doesn't block deploys.
    const blocking = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(blocking).toEqual([]);
  });
}
