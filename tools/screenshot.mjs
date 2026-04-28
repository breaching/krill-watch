#!/usr/bin/env node
/**
 * Headless screenshot tool.
 * Usage: node tools/screenshot.mjs --url <url> --out <path.png> [--width 1440] [--height 900]
 */
import { chromium } from "playwright";
import { parseArgs } from "node:util";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const { values } = parseArgs({
  options: {
    url: { type: "string" },
    out: { type: "string" },
    width: { type: "string", default: "1440" },
    height: { type: "string", default: "900" },
  },
});

if (!values.url || !values.out) {
  console.error("Usage: screenshot.mjs --url <url> --out <path.png> [--width 1440] [--height 900]");
  process.exit(1);
}

const width = parseInt(values.width, 10);
const height = parseInt(values.height, 10);

mkdirSync(dirname(values.out), { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setViewportSize({ width, height });

await page.goto(values.url, { waitUntil: "networkidle", timeout: 30000 });

// Brief extra wait for map tiles and animations to settle
await page.waitForTimeout(1500);

await page.screenshot({ path: values.out, fullPage: true });
await browser.close();

console.log(`Captured ${values.url} → ${values.out} (${width}×${height})`);
