import { expect, test } from "@playwright/test";

const DISCLOSURE = "Fictional real estate demo by Axonvia — illustrative properties only. No real appointments or transactions.";

test.describe("home page", () => {
  test("hero, CTAs and demo disclosure", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Aurel Estates/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Beyond a property\.\s*A place to belong\./);
    await expect(page.getByText(DISCLOSURE).first()).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    await page.getByRole("link", { name: "Explore Properties" }).first().click();
    await expect(page).toHaveURL(/\/properties$/);
    await page.goBack();
    await page.getByRole("link", { name: "Ask the Property Concierge" }).first().click();
    await expect(page).toHaveURL(/\/concierge$/);
  });

  test("mobile menu opens, navigates and closes with Escape", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Open menu" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    const menu = page.locator("#mobile-menu");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.click();
    await menu.getByRole("link", { name: "Properties" }).click();
    await expect(page).toHaveURL(/\/properties$/);
    await expect(menu).toBeHidden();
  });

  test("keyboard: skip link moves focus to main content", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
  });
});

test.describe("properties", () => {
  test("combined filters sync to the URL, then reset", async ({ page }) => {
    await page.goto("/properties");
    await expect(page.getByRole("status")).toContainText("6 of 6 homes");
    await page.getByLabel("City").selectOption("Austin");
    await expect(page).toHaveURL(/city=Austin/);
    await page.getByLabel("Max budget (USD)").selectOption("1250000");
    await page.getByLabel("Bedrooms").selectOption("3");
    await expect(page).toHaveURL(/city=Austin&maxPrice=1250000&minBeds=3/);
    await expect(page.getByRole("status")).toContainText("1 of 6 homes match your filters");
    await expect(page.getByRole("heading", { level: 2, name: "The Skyline Penthouse" })).toBeVisible();
    await page.getByRole("link", { name: "Reset filters" }).first().click();
    await expect(page).toHaveURL(/\/properties$/);
    await expect(page.getByRole("status")).toContainText("6 of 6 homes");
  });

  test("text search and sorting", async ({ page }) => {
    await page.goto("/properties?sort=price-asc");
    await expect(page.locator("main h2").first()).toHaveText("The Terrace House");
    await page.goto("/properties?sort=price-desc");
    await expect(page.locator("main h2").first()).toHaveText("Lakeview Villa");
    await page.goto("/properties");
    await page.getByLabel("Search").fill("rooftop");
    await expect(page).toHaveURL(/q=rooftop/);
    await expect(page.getByRole("status")).toContainText("1 of 6");
  });

  test("empty state and malformed parameters", async ({ page }) => {
    await page.goto("/properties?maxPrice=100000");
    await expect(page.getByRole("heading", { name: "No homes match every filter" })).toBeVisible();
    await expect(page.getByText("priced from $495,000 to $1,590,000")).toBeVisible();
    const res = await page.goto("/properties?city=%3Cscript%3E&minBeds=-4&sort=evil&maxPrice=abc");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("status")).toContainText("6 of 6 homes");
  });

  test("details page, related homes, viewing CTA and 404", async ({ page }) => {
    await page.goto("/properties/skyline-penthouse");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("The Skyline Penthouse");
    await expect(page.getByText("$1,150,000").first()).toBeVisible();
    await expect(page.getByText("Demo listing").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Related homes" })).toBeVisible();
    await page.getByRole("button", { name: "Show image 2 of 2" }).click();
    await expect(page.getByRole("button", { name: "Show image 2 of 2" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("link", { name: "Request a Demo Viewing" }).click();
    await expect(page).toHaveURL(/\/viewing\?property=AE-002/);
    await expect(page.getByLabel(/Demo home/)).toHaveValue("AE-002");

    const res = await page.goto("/properties/not-a-real-home");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("isn’t part of the collection");
  });
});

test.describe("concierge", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/concierge");
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
  });

  test("quick replies: Austin, <= $1.25M, 3+ beds → only The Skyline Penthouse, then viewing CTA", async ({ page }) => {
    await expect(page.getByText("Guided concierge — rule-based demo")).toBeVisible();
    await page.getByRole("button", { name: "Austin", exact: true }).click();
    await page.getByRole("button", { name: "Up to $1,250,000" }).click();
    await page.getByRole("button", { name: "3+ bedrooms" }).click();
    await page.getByRole("button", { name: "No preference" }).click();
    await expect(page.getByText(/anything that matters for how you live/)).toBeVisible();
    await page.getByRole("button", { name: "Nothing specific" }).click();
    const results = page.getByRole("list", { name: "Recommended homes" });
    await expect(results.getByRole("listitem").filter({ has: page.getByRole("heading") })).toHaveCount(1);
    await expect(results.getByRole("heading", { name: "The Skyline Penthouse" })).toBeVisible();
    await expect(results).toContainText("within your $1,250,000 budget");
    await expect(page.getByText(/When are you hoping to buy/)).toBeVisible();
    await results.getByRole("link", { name: "Request a Demo Viewing" }).click();
    await expect(page).toHaveURL(/\/viewing\?property=AE-002&from=concierge&budget=1250000/);
    await expect(page.getByLabel(/Demo home/)).toHaveValue("AE-002");
    await expect(page.getByLabel(/Budget in USD/)).toHaveValue("1250000");
    await expect(page.getByText("Selected from the concierge")).toBeVisible();
  });

  test("free text with no match offers relaxation, never out-of-budget homes", async ({ page }) => {
    await page.getByLabel("Or describe what you are looking for").fill("Any city, budget $100k, 1 bedroom, any type");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText(/None of the six demo homes fits/)).toBeVisible();
    await expect(page.getByRole("list", { name: "Recommended homes" })).toHaveCount(0);
    await page.getByRole("button", { name: /Raise my budget to \$495,000/ }).click();
    await expect(page.getByRole("list", { name: "Recommended homes" }).getByRole("heading", { name: "The Terrace House" })).toBeVisible();
  });

  test("lifestyle orders results and explains the fit; timeline answer offers to save the search", async ({ page }) => {
    await page.getByLabel("Or describe what you are looking for").fill("Anywhere in Texas, up to $2M, 3 bedrooms, any type");
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByRole("button", { name: "Pool", exact: true }).click();
    const results = page.getByRole("list", { name: "Recommended homes" });
    await expect(results.getByRole("heading").first()).toHaveText("Lakeview Villa");
    await expect(results).toContainText("Suits your interest in a pool");
    await page.getByRole("button", { name: "Within a month" }).click();
    await expect(page.getByRole("button", { name: "Save my search for an advisor" })).toBeVisible();
  });

  test("conversation survives reload within the tab; start over clears it", async ({ page }) => {
    await page.getByRole("button", { name: "Dallas", exact: true }).click();
    await expect(page.getByText(/Noted: a home in Dallas/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Noted: a home in Dallas/)).toBeVisible();
    await page.getByRole("button", { name: "Start over", exact: true }).click();
    await expect(page.getByText(/Noted: a home in Dallas/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Dallas", exact: true })).toBeVisible();
  });
});
