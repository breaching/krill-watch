#!/usr/bin/env node
/**
 * Headless screenshot utility using Playwright.
 * Usage: node tools/screenshot.mjs --url <url> --out <path> [--width=1440] [--height=900]
 */
import pkg from "/home/user/krill-watch/web/node_modules/playwright-core/index.js";
const { chromium } = pkg;
import { parseArgs } from "node:util";
import { resolve } from "node:path";

const { values } = parseArgs({
  options: {
    url: { type: "string" },
    out: { type: "string" },
    width: { type: "string", default: "1440" },
    height: { type: "string", default: "900" },
  },
  strict: true,
});

if (!values.url || !values.out) {
  console.error("Usage: node tools/screenshot.mjs --url <url> --out <file> [--width=1440] [--height=900]");
  process.exit(1);
}

const width = parseInt(values.width, 10);
const height = parseInt(values.height, 10);
const outPath = resolve(values.out);

// Use system chromium or playwright-managed chromium
const executablePath = process.env.CHROMIUM_PATH || "/tmp/chrome-linux/chrome";

const browser = await chromium.launch({
  executablePath,
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--headless=new",
  ],
});

const context = await browser.newContext({
  viewport: { width, height },
});
const page = await context.newPage();

await page.goto(values.url, { waitUntil: "networkidle", timeout: 30000 });
await page.screenshot({ path: outPath, fullPage: true });

await browser.close();
console.log(`Screenshot saved: ${outPath} (${width}x${height})`);
