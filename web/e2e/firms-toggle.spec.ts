import { test, expect } from "@playwright/test";

// Locks down the FIRMS layer integration: clicking the toggle must fire
// a request to /api/firms/recent. The label must update after the
// response (count or `(key missing)`).

test.describe("/en/vessels — FIRMS toggle", () => {
  test("toggles FIRMS layer + fires API call", async ({ page }) => {
    // Wait for the FIRMS API call after the click.
    const apiCall = page.waitForResponse(
      (resp) =>
        resp.url().includes("/api/firms/recent") &&
        resp.request().method() === "GET",
      { timeout: 15_000 },
    );

    await page.goto("/en/vessels");

    const firmsBtn = page.getByRole("button", { name: /FIRMS detections/i });
    await expect(firmsBtn).toBeVisible();
    await expect(firmsBtn).toHaveAttribute("aria-pressed", "false");
    await firmsBtn.click();
    await expect(firmsBtn).toHaveAttribute("aria-pressed", "true");

    const resp = await apiCall;
    expect(resp.status()).toBe(200);

    // Label updates to either `(N)` count or `(key missing)`.
    await expect(firmsBtn).toContainText(/\(\d+\)|key missing/i);

    // URL persists the choice.
    expect(page.url()).toContain("firms=1");
  });
});
