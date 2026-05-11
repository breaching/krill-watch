// One-shot Playwright runner that captures the screenshots embedded in
// the top-level README. Run while `npm run dev` is up:
//
//   cd web
//   node scripts/capture-readme-screenshots.mjs
//
// Output: docs/screenshots/*.png at the repo root.

import { chromium } from "playwright";
import path from "node:path";
import { promises as fs } from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const OUT_DIR = path.join(REPO_ROOT, "docs", "screenshots");

const BASE = process.env.SCREENSHOT_BASE_URL || "http://127.0.0.1:3000";

// `viewport` lets the capture clip below-the-fold for pages where
// full-page would produce a tall, illegible README image (maps, narrow
// content). `waitFor` is a CSS selector the page must reveal before we
// snap, so a slow API or map-tile fetch never traps us in an empty shot.
const SHOTS = [
  {
    slug: "landing-fr",
    url: "/fr",
    fullPage: true,
    waitFor: "img[src*='krill-wars-poster']",
    extraWait: 1500,
  },
  {
    slug: "landing-en",
    url: "/en",
    fullPage: true,
    waitFor: "img[src*='krill-wars-poster']",
    extraWait: 1500,
  },
  {
    slug: "campaign-krill",
    url: "/fr/campagnes/krill",
    fullPage: true,
    waitFor: "section[aria-labelledby='campaign-video-heading']",
    extraWait: 3000,
  },
  {
    slug: "vessels",
    url: "/fr/vessels",
    viewport: { width: 1440, height: 1100 },
    fullPage: false,
    waitFor: "canvas.maplibregl-canvas",
    extraWait: 2500,
  },
  {
    slug: "live-tracker",
    url: "/fr/live",
    viewport: { width: 1440, height: 900 },
    fullPage: false,
    waitFor: "canvas.maplibregl-canvas",
    extraWait: 3500,
  },
  {
    slug: "vessel-detail",
    url: "/fr/vessels/antarctic_endurance",
    viewport: { width: 1440, height: 1100 },
    fullPage: false,
    waitFor: "canvas.maplibregl-canvas",
    extraWait: 2500,
  },
  {
    slug: "about",
    url: "/fr/about",
    viewport: { width: 1440, height: 1500 },
    fullPage: false,
    waitFor: "h1",
  },
];

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: process.env.HEADLESS !== "false" });
  const baseContext = {
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
  };

  for (const shot of SHOTS) {
    const context = await browser.newContext({
      ...baseContext,
      viewport: shot.viewport ?? baseContext.viewport,
    });
    const page = await context.newPage();
    const url = `${BASE}${shot.url}`;
    process.stdout.write(`→ ${shot.slug.padEnd(20)} ${url}\n`);

    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    } catch (err) {
      process.stdout.write(
        `  network-idle timeout, continuing: ${String(err).slice(0, 120)}\n`,
      );
    }

    // Suppress dynamic embeds + animations so the capture is stable.
    await page.addStyleTag({
      content: `
        iframe[src*="youtube"] { background: #06080d !important; }
        .animate-pulse { animation: none !important; }
        [class*="animate-"] { animation-duration: 0s !important; }
      `,
    });

    if (shot.waitFor) {
      try {
        await page.waitForSelector(shot.waitFor, { timeout: 12_000 });
      } catch {
        process.stdout.write(`  selector "${shot.waitFor}" never appeared\n`);
      }
    }
    if (shot.extraWait) {
      await page.waitForTimeout(shot.extraWait);
    } else {
      await page.waitForTimeout(1200);
    }

    const out = path.join(OUT_DIR, `${shot.slug}.png`);
    await page.screenshot({ path: out, fullPage: shot.fullPage });
    process.stdout.write(`  saved ${path.relative(REPO_ROOT, out)}\n`);
    await context.close();
  }

  await browser.close();
}

main().catch((err) => {
  process.stderr.write(`fatal: ${err.stack || err}\n`);
  process.exit(1);
});
