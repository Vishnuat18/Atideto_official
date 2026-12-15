import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const OUT = path.join(process.cwd(), "qa_screenshots", "about");
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://127.0.0.1:3100/about", { waitUntil: "networkidle" }).catch(async () => {
  // Server may not be running — capture skipped cleanly if not listening
  console.log("SKIP: local server not listening on 3100");
  await browser.close();
  process.exit(0);
});
await page.screenshot({ path: path.join(OUT, "before-desktop-1440.png"), fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: path.join(OUT, "before-mobile-390.png"), fullPage: true });
await browser.close();
console.log("Captured before screenshots cleanly.");
