import { test, expect } from "@playwright/test";

// Locks down the FIRMS layer integration: clicking the toggle must fire
// a request to /api/firms/recent. The label must update after the
// response (count or `(key missing)`).

test.describe("/en/vessels - FIRMS toggle", () => {
  test("toggles FIRMS layer + fires API call", async ({ page }) => {
    // Land on the page and confirm the toggle is wired before exercising it.
    // Setting up the response listener BEFORE goto raced under parallel load
    // - the page's own initial fetches could resolve in front of the listener
    // attach, leaving the test waiting for a response that already happened.
    await page.goto("/en/vessels");

    const firmsBtn = page.getByRole("button", { name: /FIRMS detections/i });
    await expect(firmsBtn).toBeVisible();
    await expect(firmsBtn).toHaveAttribute("aria-pressed", "false");

    // Set up the response listener AFTER goto and BEFORE the click so the
    // network event we're waiting for is the click-triggered one, not a
    // stray initial fetch.
    const [resp] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().includes("/api/firms/recent") &&
          r.request().method() === "GET",
        { timeout: 15_000 },
      ),
      firmsBtn.click(),
    ]);

    await expect(firmsBtn).toHaveAttribute("aria-pressed", "true");
    expect(resp.status()).toBe(200);

    // Label updates to either `(N)` count or `(key missing)`.
    await expect(firmsBtn).toContainText(/\(\d+\)|key missing/i);

    // URL persists the choice. router.replace is async and lags under
    // parallel load, so we poll instead of asserting immediately.
    await expect.poll(() => page.url(), { timeout: 5_000 }).toContain("firms=1");
  });
});
