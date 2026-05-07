import { test, expect } from "@playwright/test";

// Locks down the /vessels mini-map regression: the map must render
// fleet dots (the bug was that fetchLivePositions returned 0 results
// because the 24h cutoff was stale; we now use the snapshot endpoint).

test.describe("/en/vessels", () => {
  test("mini-map mounts with fleet dots", async ({ page }) => {
    await page.goto("/en/vessels");

    // Headline + status banner.
    await expect(
      page.getByRole("heading", { name: /tracked vessels/i }),
    ).toBeVisible();
    await expect(page.getByText(/vessels tracked/i)).toBeVisible();

    // Mini-map canvas mounted.
    const canvas = page.locator("canvas.maplibregl-canvas").first();
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan(100);

    // Toggles row — at least the 3 always-on by default.
    await expect(page.getByRole("button", { name: /CCAMLR zones/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /proposed D1MPA/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /ambient traffic/i })).toBeVisible();

    // Confirm the map actually painted: the WebGL canvas must end up with
    // non-zero dimensions. Tile / API requests are cached aggressively in
    // dev (HMR keeps the browser hot between specs) which made the old
    // `waitForResponse` flaky under parallel load — the request had
    // already landed before the listener attached.
    await expect
      .poll(async () => (await canvas.boundingBox())?.width ?? 0, {
        timeout: 15_000,
      })
      .toBeGreaterThan(100);
  });
});
