import { test, expect } from "@playwright/test";

// Locks down the Wikidata fix: Aker BioMarine must resolve via the
// alias-strip cascade and the operator background section must render
// the country, founded year, and Wikipedia summary on the dossier.

test.describe("/en/vessels/antarctic_endurance - operator background", () => {
  test("Aker BioMarine resolves through Wikidata", async ({ page }) => {
    await page.goto("/en/vessels/antarctic_endurance");

    // Section heading.
    await expect(
      page.getByRole("heading", { name: /operator background/i }),
    ).toBeVisible();

    // Structured facts - country + founded.
    await expect(page.getByText(/Norway/i)).toBeVisible();
    await expect(page.getByText("Founded")).toBeVisible();
    await expect(page.getByText(/2006/)).toBeVisible();

    // Wikipedia link present.
    const wpLink = page.locator('a[href*="wikipedia.org/wiki/Aker"]').first();
    await expect(wpLink).toBeVisible();

    // Free-text summary contains the company description.
    await expect(page.getByText(/krill-derived/i)).toBeVisible();
  });
});
