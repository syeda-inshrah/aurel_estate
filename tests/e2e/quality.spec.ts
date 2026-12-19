import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import { E2E_ADMIN } from "../../playwright.config";

const PAGES = ["/", "/properties", "/properties/lakeview-villa", "/concierge", "/viewing", "/privacy", "/request/success", "/admin/login", "/unsubscribe?token=sample-token-for-layout-check"];
const WIDTHS = [360, 390, 768, 1024, 1440];

test.describe("accessibility (axe-core, WCAG 2.1 A/AA rules)", () => {
  for (const path of PAGES) {
    test(`no serious or critical violations on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      const summary = serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
      expect(summary, summary.join("\n")).toEqual([]);
    });
  }
});

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
}

test("admin dashboard: accessible, usable at phone width, screenshots for review", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(E2E_ADMIN.email);
  await page.getByLabel("Password").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  const leadId = (await (await page.request.get("/api/admin/leads")).json()).leads[0]?.id;
  const firstLink = async (list: string, prefix: string) => {
    await page.goto(list);
    return page.locator(`a[href^="${prefix}"]`).first().getAttribute("href");
  };
  const viewing = await firstLink("/admin/viewings", "/admin/viewings/");
  const email = await firstLink("/admin/emails", "/admin/emails/");
  const pages = ["/admin", "/admin/leads", `/admin/leads/${leadId}`, "/admin/viewings", viewing!, "/admin/emails", email!, "/admin/automation"];
  for (const path of pages) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const found = await axe(page);
    expect(found, `${path}\n${found.join("\n")}`).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [name, path] of [["admin-overview", "/admin"], ["admin-lead", `/admin/leads/${leadId}`], ["admin-viewing", viewing!], ["admin-email", email!], ["admin-automation", "/admin/automation"]] as const) {
    await page.goto(path);
    await page.screenshot({ path: `docs/screenshots/${name}-1440.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/admin", "/admin/leads", `/admin/leads/${leadId}`, viewing!]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} overflows by ${overflow}px at 390px`).toBeLessThanOrEqual(0);
  }
  await page.goto("/admin");
  await page.screenshot({ path: "docs/screenshots/admin-overview-390.png", fullPage: true });
});

test.describe("responsive layout", () => {
  fs.mkdirSync("docs/screenshots", { recursive: true });
  for (const width of WIDTHS) {
    test(`no horizontal scrolling at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/", "/properties", "/properties/skyline-penthouse", "/concierge", "/viewing"]) {
        await page.goto(path);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${path} overflows by ${overflow}px at ${width}px`).toBeLessThanOrEqual(0);
      }
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `docs/screenshots/home-${width}.png`, fullPage: false });
    });
  }

  test("responsive images: phones get lighter files, desktop keeps full quality", async ({ page }) => {
    await page.goto("/");
    const picture = page.locator('picture:has(img[src*="hero-estate"])');
    const desktop = (await picture.locator('source[media="(min-width: 768px)"]').getAttribute("srcset")) ?? "";
    const mobile = (await picture.locator("img").getAttribute("srcset")) ?? "";
    // desktop: quality 90, up to the 1672 px source, never beyond it
    expect(desktop).toMatch(/w=1672&q=90 1672w/);
    expect(desktop).not.toMatch(/q=(65|75)/);
    expect(desktop).not.toMatch(/w=(2048|3840)/);
    // phones: quality 65, capped at 1080 px
    expect(mobile).toMatch(/q=65/);
    expect(mobile).not.toMatch(/q=90/);
    const widths = [...mobile.matchAll(/ (\d+)w/g)].map((m) => Number(m[1]));
    expect(Math.max(...widths)).toBeLessThanOrEqual(1080);
    await expect(picture.locator("img")).toHaveAttribute("fetchpriority", "high");
    const lazy = await page.locator('img[loading="lazy"]').count();
    expect(lazy).toBeGreaterThan(0);
  });

  test("each device downloads only its own image variant", async ({ browser }) => {
    for (const [width, q] of [[390, "65"], [1440, "90"]] as const) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await ctx.newPage();
      const heroRequests: string[] = [];
      page.on("request", (r) => r.url().includes("hero-estate") && heroRequests.push(r.url()));
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      expect(heroRequests.length, `${width}px`).toBe(1);
      expect(new URL(heroRequests[0]).searchParams.get("q"), `${width}px`).toBe(q);
      await ctx.close();
    }
  });

  test("supplied images keep their native aspect ratio (no cropping or distortion)", async ({ page }) => {
    for (const path of ["/", "/properties", "/properties/skyline-penthouse", "/viewing?property=AE-006"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const frames = await page.locator('img[src*="images%2F"]:not([src*="aurel-logo"])').evaluateAll((imgs) =>
        (imgs as HTMLImageElement[])
          .filter((i) => i.getBoundingClientRect().width > 80 && i.naturalWidth > 0)
          .map((i) => {
            const r = i.getBoundingClientRect();
            return { src: i.currentSrc, frame: r.width / r.height, natural: i.naturalWidth / i.naturalHeight };
          }),
      );
      expect(frames.length, path).toBeGreaterThan(0);
      for (const f of frames) expect(Math.abs(f.frame - f.natural), `${path} ${f.src}`).toBeLessThan(0.02);
    }
  });

  test("the original logo is shown whole on an ivory surface", async ({ page }) => {
    await page.goto("/");
    const plaque = page.locator("footer span.bg-ivory");
    await expect(plaque.locator('img[src*="aurel-logo"]')).toHaveAttribute("alt", "Aurel Estates");
    const bg = await plaque.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).toBe("rgb(245, 241, 232)");
  });

  test("reduced motion is respected", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/");
    const duration = await page.locator("h1").evaluate((el) => getComputedStyle(el).animationDuration);
    expect(parseFloat(duration)).toBeLessThan(0.01);
    await ctx.close();
  });
});

test.describe("scroll motion", () => {
  test("desktop: the showcase pins and moves sideways; content is never left hidden", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const viewport = page.locator("[data-showcase-viewport]");
    await expect(viewport).toHaveClass(/is-pinned/);
    const track = page.locator("[data-showcase-track]");
    const top = await page.locator("[data-showcase]").evaluate((el) => el.getBoundingClientRect().top + scrollY);
    await page.evaluate((y) => scrollTo({ top: y + 900, behavior: "instant" }), top);
    await expect.poll(() => track.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBeLessThan(-200);
    // Scroll to the end: every staggered card and revealed block has finished entering.
    for (let y = 0; y < 30000; y += 700) {
      await page.evaluate((v) => scrollTo({ top: v, behavior: "instant" }), y);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(1800);
    const hidden = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("[data-stagger-item], [data-reveal], [data-footer-item]")).filter((el) => getComputedStyle(el).opacity !== "1").length,
    );
    expect(hidden).toBe(0);
  });

  test("reduced motion: no pinning, no hidden content, showcase is a swipeable row", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto("/");
    await page.waitForTimeout(1500);
    await expect(page.locator("[data-showcase-viewport]")).not.toHaveClass(/is-pinned/);
    expect(await page.locator("[data-showcase-viewport]").evaluate((el) => getComputedStyle(el).overflowX)).toBe("auto");
    const notVisible = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("[data-stagger-item], [data-reveal], .rw-i")).filter((el) => getComputedStyle(el).opacity !== "1" || !["none", "matrix(1, 0, 0, 1, 0, 0)"].includes(getComputedStyle(el).transform)).length,
    );
    expect(notVisible).toBe(0);
    await ctx.close();
  });
});

/** Scrolls the whole page so lazy-loaded images load, then waits for every image to decode. */
async function scrollThrough(page: import("@playwright/test").Page) {
  await page.waitForLoadState("networkidle");
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 600) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(80);
  }
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0));
  await page.evaluate(() => window.scrollTo(0, 0));
}

test("full-page screenshots for review", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [name, path] of [["home", "/"], ["properties", "/properties"], ["detail", "/properties/lakeview-villa"], ["viewing", "/viewing?property=AE-002"]] as const) {
    await page.goto(path);
    await scrollThrough(page);
    await page.screenshot({ path: `docs/screenshots/${name}-1440-full.png`, fullPage: true });
  }
  await page.goto("/concierge");
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: "Austin", exact: true }).click();
  await page.getByRole("button", { name: "Up to $1,250,000" }).click();
  await page.getByRole("button", { name: "3+ bedrooms" }).click();
  await page.getByRole("button", { name: "No preference" }).click();
  await page.getByRole("button", { name: "Nothing specific" }).click();
  await expect(page.getByRole("list", { name: "Recommended homes" })).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/concierge-1440.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/properties");
  await scrollThrough(page);
  await page.screenshot({ path: "docs/screenshots/properties-390-full.png", fullPage: true });
});
