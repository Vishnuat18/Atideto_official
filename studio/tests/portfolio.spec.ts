import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const QA_DIR = path.join(process.cwd(), "qa_screenshots", "v4");
fs.mkdirSync(QA_DIR, { recursive: true });

const SERVICE_SLUGS = [
  "reels-shorts",
  "youtube-editing",
  "product-ads",
  "social-ads",
  "brand-films",
  "podcast-repurposing",
  "motion-graphics",
  "ai-assisted-video",
  "short-film-editing",
];

const ROUTES = [
  "/",
  "/services",
  ...SERVICE_SLUGS.map((s) => `/services/${s}`),
  "/partnership",
  "/workflow",
  "/work",
  "/work/cinema-brand-cut",
  "/work/editing-bay-pacing",
  "/work/multi-format-ads",
  "/work/product-optic-grade",
  "/work/podcast-studio-mix",
  "/work/prism-optical",
  "/about",
  "/contact",
  "/privacy",
];

const VIEWPORT_WIDTHS = [320, 390, 768, 1024, 1440];

test.describe("Atideto V4 — 9 Services (5 Sections), Partnership Page & Editor Cleanup Audit", () => {
  test("All 22 routes render with zero console errors, broken images, editor links, and valid 404", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(`PAGEERROR: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`CONSOLE ERROR: ${msg.text()}`);
    });

    for (const route of ROUTES) {
      const res = await page.goto(route, { waitUntil: "networkidle" });
      expect(res?.status(), `HTTP status for ${route}`).toBe(200);

      // Single H1 check
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1").first()).toBeVisible();

      // Zero links pointing to removed /editors routes
      const editorLinks = await page.locator('a[href^="/editors"]').count();
      expect(editorLinks, `Dead /editors links found on ${route}`).toBe(0);

      // Zero broken images
      const brokenImgs = await page.evaluate(async () => {
        const imgs = Array.from(document.querySelectorAll("img"));
        for (const img of imgs) {
          img.loading = "eager";
          img.scrollIntoView({ behavior: "instant", block: "center" });
        }
        await new Promise((r) => setTimeout(r, 150));
        return imgs
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.getAttribute("src"));
      });
      expect(brokenImgs, `Broken images on ${route}`).toEqual([]);
    }

    expect(errors, "Zero console/page errors across all routes").toEqual([]);

    const missing = await page.goto("/missing-study-route", { waitUntil: "domcontentloaded" });
    expect(missing?.status()).toBe(404);
    await expect(page.getByText("Missing reel slate.")).toBeVisible();
  });

  test("Services index displays 9 unique canonical services with 9 unique images", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/work", { waitUntil: "networkidle" });
    await expect(page.locator("[data-catalog-card]").getByText("Concept / Studio Study")).toHaveCount(0);
    await expect(page.locator("[data-catalog-card]").getByText(/16:9\s*·\s*00:06/)).toHaveCount(0);
    await page.screenshot({ path: path.join(QA_DIR, "desktop-work-clean.png"), fullPage: true });
    await page.goto("/services", { waitUntil: "networkidle" });

    const serviceCards = page.locator("main section a[href^='/services/']");
    await expect(serviceCards).toHaveCount(9);

    const imgSrcs = await page.evaluate(() =>
      Array.from(document.querySelectorAll("main section img")).map((img) => img.getAttribute("src"))
    );
    expect(imgSrcs.length).toBe(9);
    expect(new Set(imgSrcs).size, "Every service must have its own unique image").toBe(9);

    await page.screenshot({ path: path.join(QA_DIR, "desktop-services-9.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(QA_DIR, "mobile-services-9.png"), fullPage: true });
  });

  test("Service detail pages follow the exact 5-section A-E structure with zero prohibited sections", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    for (const slug of SERVICE_SLUGS) {
      await page.goto(`/services/${slug}`, { waitUntil: "networkidle" });
      const sectionCount = await page.locator("main section").count();
      expect(sectionCount, `Service /services/${slug} must have strictly 5 sections (A-E)`).toBe(5);

      // No inline lead form, FAQ, or partnership card lists on service pages
      await expect(page.locator("main form")).toHaveCount(0);
      await expect(page.getByText(/Frequently Asked|FAQ/i)).toHaveCount(0);
      await expect(page.getByText("Project-based editing")).toHaveCount(0);
      await expect(page.getByText("White-label post-production")).toHaveCount(0);

      // Contextual partnership link inside section E
      await expect(
        page.locator(`main section a[href="/partnership?service=${slug}"]`)
      ).toHaveCount(1);
    }

    // Visual snapshots of Reels & Short Film service detail pages
    await page.goto("/services/reels-shorts", { waitUntil: "networkidle" });
    await page.screenshot({ path: path.join(QA_DIR, "desktop-service-reels-full.png"), fullPage: true });
    await page.goto("/services/short-film-editing", { waitUntil: "networkidle" });
    await page.screenshot({ path: path.join(QA_DIR, "desktop-service-shortfilm-full.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(QA_DIR, "mobile-service-shortfilm-hero.png") });
  });

  test("Partnership page has strictly 3 sections and preserves service+partnership params to /contact", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/partnership?service=product-ads", { waitUntil: "networkidle" });

    // Strictly 3 content sections (P1 hero, P2 models, P3 closing CTA)
    await expect(page.locator("main section")).toHaveCount(3);
    await expect(page.locator("h1")).toHaveText("Work with us.");
    await expect(page.getByText("Project-based editing")).toBeVisible();
    await expect(page.getByText("Ongoing editing partnership")).toBeVisible();
    await expect(page.getByText("Campaign & bulk editing")).toBeVisible();
    await expect(page.getByText("White-label post-production")).toBeVisible();
    await expect(page.getByText("Dedicated editing support")).toHaveCount(0);
    await expect(page.locator("main form")).toHaveCount(0);

    await page.screenshot({ path: path.join(QA_DIR, "desktop-partnership-full.png"), fullPage: true });

    // Click model CTA and verify both service & partnership preselect cleanly in /contact
    await page.getByRole("link", { name: "Discuss a campaign" }).click();
    await expect(page).toHaveURL(/\/contact\?service=product-ads&partnership=campaign-bulk/);
    await expect(page.locator("#contact-service")).toHaveValue("product-ads");
    await expect(page.locator("#contact-partnership")).toHaveValue("campaign-bulk");

    // Verify user can change or clear selections
    await page.locator("#contact-service").selectOption("");
    await expect(page.locator("#contact-service")).toHaveValue("");
    await page.locator("#contact-partnership").selectOption("white-label");
    await expect(page.locator("#contact-partnership")).toHaveValue("white-label");

    // Mobile snapshot of /partnership
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/partnership", { waitUntil: "networkidle" });
    await page.screenshot({ path: path.join(QA_DIR, "mobile-partnership-full.png"), fullPage: true });
  });

  test("Unknown query IDs are safely ignored on /contact & legacy /editors URLs redirect cleanly", async ({
    page,
  }) => {
    await page.goto("/contact?service=invalid-slug&partnership=bogus-id", { waitUntil: "networkidle" });
    await expect(page.locator("#contact-service")).toHaveValue("");
    await expect(page.locator("#contact-partnership")).toHaveValue("");

    // Permanent redirects for removed editor routes
    const dirRes = await page.goto("/editors", { waitUntil: "networkidle" });
    expect(dirRes?.status()).toBe(200);
    await expect(page).toHaveURL(/\/about$/);

    const slugRes = await page.goto("/editors/assembly-and-pacing", { waitUntil: "networkidle" });
    expect(slugRes?.status()).toBe(200);
    await expect(page).toHaveURL(/\/work$/);
  });

  test("Responsive sweep 320px-1440px has zero horizontal overflow across key routes", async ({ page }) => {
    for (const route of ["/", "/services", "/services/reels-shorts", "/partnership", "/contact"]) {
      for (const width of VIEWPORT_WIDTHS) {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
        await page.goto(route, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(
          overflow.scrollWidth,
          `Overflow on ${route} at ${width}px (${overflow.scrollWidth} > ${overflow.clientWidth})`
        ).toBeLessThanOrEqual(overflow.clientWidth);
      }
    }
  });

  test("Reduced motion & mobile drawer show Partnership and exclude Editors", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toHaveCSS("opacity", "1");

    await page.getByRole("button", { name: "Open navigation menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Mobile navigation" });
    await expect(drawer.getByRole("link", { name: /Partnership/i })).toBeVisible();
    await expect(drawer.getByRole("link", { name: /Editors/i })).toHaveCount(0);
  });

  test("Redesigned /about page has strictly 4 sections, zero overflow (320-1920px), loaded alpha frames & captures screenshots", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(`PAGEERROR: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`CONSOLE ERROR: ${msg.text()}`);
    });

    const qaAbout = path.join(process.cwd(), "qa_screenshots", "about");
    fs.mkdirSync(qaAbout, { recursive: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/about", { waitUntil: "networkidle" });

    // Strictly 4 content sections (A Hero, B Studio, C Principles, D Closing)
    await expect(page.locator("main section")).toHaveCount(4);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toContainText("Every frame");
    await expect(page.locator("h1")).toContainText("has a purpose.");
    await expect(page.locator('a[href^="/editors"]')).toHaveCount(0);
    await expect(page.getByText("Clarity first")).toBeVisible();
    await expect(page.getByText("Care in the details")).toBeVisible();
    await expect(page.getByText("Honest collaboration")).toBeVisible();

    // Ensure all 4 transparent film-frame layers loaded cleanly
    const brokenAboutImgs = await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("main img"));
      for (const img of imgs) {
        img.loading = "eager";
        img.scrollIntoView({ behavior: "instant", block: "center" });
      }
      await new Promise((r) => setTimeout(r, 250));
      return imgs
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.getAttribute("src"));
    });
    expect(brokenAboutImgs).toEqual([]);

    // Capture desktop full & hero (wait for hero animation settle)
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1100);
    await page.screenshot({ path: path.join(qaAbout, "desktop-1440-hero.png") });
    await page.screenshot({ path: path.join(qaAbout, "desktop-1440-full.png"), fullPage: true });

    // Responsive sweep 320px–1920px
    for (const width of [320, 375, 390, 768, 1024, 1440, 1920]) {
      const height = width < 768 ? 844 : 900;
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      const ov = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(ov.scrollWidth, `Overflow on /about at ${width}px`).toBeLessThanOrEqual(ov.clientWidth);

      if (width === 768) {
        await page.screenshot({ path: path.join(qaAbout, "tablet-768-full.png"), fullPage: true });
      }
      if (width === 390) {
        await page.screenshot({ path: path.join(qaAbout, "mobile-390-hero.png") });
        await page.screenshot({ path: path.join(qaAbout, "mobile-390-full.png"), fullPage: true });
      }
    }

    // Reduced motion check
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/about", { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toHaveCSS("opacity", "1");
    expect(errors).toEqual([]);
  });
});
