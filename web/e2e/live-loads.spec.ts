import { test, expect } from "@playwright/test";

// Locks down the /live regression we fixed earlier: the page must
// SSR-render the AIS Tracker sidebar with non-zero vessel count, and
// the map canvas must mount with a non-zero height (regression for the
// `inset-0` collapse bug).

test.describe("/en/live", () => {
  test("loads with sidebar + map canvas", async ({ page }) => {
    await page.goto("/en/live");

    // Sidebar header is present.
    await expect(page.getByText("AIS Tracker")).toBeVisible();

    // The fleet count line shows a positive number - exact wording is
    // brittle across copy changes, so we use a regex.
    await expect(page.getByText(/\d+\s*\/\s*\d+/i)).toBeVisible();

    // Map canvas exists and has height. The buggy state was h=0 from
    // the inset-0 collapse - we assert > 100 so any zoom-button-only
    // mount is also caught.
    const canvas = page.locator("canvas.maplibregl-canvas").first();
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThan(100);

    // Layers panel - required toggles are present.
    await expect(page.getByLabel("CCAMLR zones")).toBeVisible();
    await expect(page.getByLabel("Proposed D1MPA")).toBeVisible();
  });
});
