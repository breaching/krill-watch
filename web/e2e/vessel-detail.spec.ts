import { test, expect } from "@playwright/test";

// Locks down the BIG P0 we fixed: vessel detail pages were rendering a
// black screen because the MapLibre container had height 0 from
// `inset-0` colliding with maplibre-gl.css `position: relative`. The
// regression assertion is: history map canvas height > 100 px.

test.describe("/en/vessels/[slug]", () => {
  test("antarctic_endurance dossier renders with replay map", async ({ page }) => {
    await page.goto("/en/vessels/antarctic_endurance");

    // Identity block.
    await expect(
      page.getByRole("heading", { name: "Antarctic Endurance" }),
    ).toBeVisible();
    await expect(page.getByText(/IMO 9806079|IMO 9827891/i)).toBeVisible();
    // Severity badge near the page header — there are multiple "CRITICAL"
    // strings on the page (header chip + event log entries), so we
    // match the first occurrence rather than asserting uniqueness.
    await expect(page.getByText("CRITICAL").first()).toBeVisible();

    // Replay map: canvas mounts with non-zero height.
    const historyHeading = page.getByRole("heading", { name: /30-day history/i });
    await expect(historyHeading).toBeVisible();
    const canvas = page.locator("canvas.maplibregl-canvas").first();
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan(100);

    // Timeline scrubber — range buttons live inside a `role="tablist"`
    // and therefore have `role="tab"`. Labels are "30 d" / "90 d" in
    // the underlying DOM (CSS uppercases visually); accessible-name
    // matching reads raw text.
    await expect(page.getByRole("tab", { name: /30\s*d/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /90\s*d/i })).toBeVisible();
  });
});
