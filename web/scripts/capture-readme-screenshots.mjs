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

const SHOTS = [
  { slug: "landing-fr", url: "/fr", fullPage: true, wait: 2500 },
  { slug: "landing-en", url: "/en", fullPage: true, wait: 2500 },
  { slug: "campaign-krill", url: "/fr/campagnes/krill", fullPage: true, wait: 2500 },
  { slug: "vessels", url: "/fr/vessels", fullPage: false, wait: 3500 },
  { slug: "live-tracker", url: "/fr/live", fullPage: false, wait: 4000 },
  { slug: "transhipments", url: "/fr/transhipments", fullPage: false, wait: 2500 },
  { slug: "about", url: "/fr/about", fullPage: true, wait: 2000 },
];

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
  });
  const page = await context.newPage();

  for (const shot of SHOTS) {
    const url = `${BASE}${shot.url}`;
    process.stdout.write(`→ ${shot.slug.padEnd(20)} ${url}\n`);
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    } catch (err) {
      process.stdout.write(`  network-idle timeout, continuing: ${String(err).slice(0, 120)}\n`);
    }
    // Suppress dynamic embeds (YouTube iframe loaders) so the layout is
    // captured without third-party cookie banners or loading spinners.
    await page.addStyleTag({
      content: `
        iframe[src*="youtube"] { background: #06080d !important; }
        .animate-pulse { animation: none !important; }
      `,
    });
    await page.waitForTimeout(shot.wait);
    const out = path.join(OUT_DIR, `${shot.slug}.png`);
    await page.screenshot({ path: out, fullPage: shot.fullPage });
    process.stdout.write(`  saved ${path.relative(REPO_ROOT, out)}\n`);
  }

  await browser.close();
}

main().catch((err) => {
  process.stderr.write(`fatal: ${err.stack || err}\n`);
  process.exit(1);
});
