import { defineConfig, devices } from "@playwright/test";

// CI-friendly Playwright config. Tests assume the dev server is already
// running on http://127.0.0.1:3000 - locally that's `npm run dev` in a
// second terminal, in CI it's spun up by the workflow file.
//
// We deliberately do NOT use Playwright's `webServer` option to spawn
// the dev server: this project has both a Python backend AND a Next.js
// frontend, and the orchestration is owned by `npm run dev` (root
// package.json), not Playwright.

const PORT = process.env.PLAYWRIGHT_PORT || "3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? "github" : "list",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
    // Headless on CI; headed locally for easier debugging via `npx
    // playwright test --headed`.
    headless: !process.env.PWDEBUG,
    // Default viewport - most regressions are around the map sizing,
    // which fails differently on narrow vs wide. We keep one wide
    // (desktop) profile here; a future spec can add a mobile profile.
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
