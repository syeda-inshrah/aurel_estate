import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN } from "../../playwright.config";

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(E2E_ADMIN.email);
  await page.getByLabel("Password").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

const input = (page: Page) => page.locator("#concierge-input");

/**
 * The whole journey with fictional data: a visitor talks to the concierge,
 * saves their search with consent, requests a viewing, and an admin confirms it.
 * Email goes to the local mock outbox; n8n runs in simulate mode.
 */
test.describe.serial("visitor → lead → viewing → admin", () => {
  test("concierge: conversational capture with consent, never sending contact details to the concierge API", async ({ page }) => {
    const conciergeBodies: string[] = [];
    page.on("request", (r) => r.url().endsWith("/api/concierge") && conciergeBodies.push(r.postData() ?? ""));
    await page.goto("/concierge");
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();

    await input(page).fill("Austin, up to $1.25M, 3 bedrooms, any type, buying within a month");
    await page.getByRole("button", { name: "Send" }).click();
    await page.getByRole("button", { name: "Outdoor living" }).click();
    await expect(page.getByRole("list", { name: "Recommended homes" }).getByRole("heading", { name: "The Skyline Penthouse" })).toBeVisible();

    await page.getByRole("button", { name: "Save my search for an advisor" }).click();
    await expect(page.getByLabel("Your name")).toBeFocused();
    await input(page).fill("x");
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /Enter a name/ })).toBeVisible();
    await input(page).fill("Avery Journey");
    await page.getByRole("button", { name: "Next" }).click();
    await input(page).fill("not-an-email");
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /valid email/ })).toBeVisible();
    await input(page).fill("avery.journey@example.com");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Skip" }).click();

    await page.getByRole("button", { name: "Save my details" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /Please agree/ })).toBeVisible();
    await page.getByRole("checkbox", { name: /Required/ }).check();
    await page.getByRole("checkbox", { name: /Optional/ }).check();
    await page.getByRole("button", { name: "Save my details" }).click();
    await expect(page.getByText(/Your search is saved under reference AEL-[2-9A-Z]{6}/)).toBeVisible();
    await expect(page.getByText(/local mock outbox/)).toBeVisible();

    // Privacy: contact details never went to the concierge endpoint, nor into tab storage.
    expect(conciergeBodies.length).toBeGreaterThan(0);
    for (const b of conciergeBodies) expect(b).not.toContain("avery.journey@example.com");
    const stored = await page.evaluate(() => JSON.stringify(sessionStorage));
    expect(stored).not.toContain("avery.journey@example.com");
    expect(stored).not.toContain("Avery Journey");
  });

  test("viewing request: validation, then an honest pending receipt", async ({ page }) => {
    await page.goto("/viewing");
    await page.getByRole("button", { name: "Send demo viewing request" }).click();
    const alert = page.locator("main form").getByRole("alert");
    await expect(alert).toContainText("Please correct the highlighted fields");
    await expect(alert).toContainText("Choose one of the demo homes");

    await page.goto("/viewing?property=AE-002");
    await page.getByRole("button", { name: "Fill with sample data" }).click();
    await page.getByLabel(/^Name/).fill("Avery Journey");
    await page.getByLabel(/^Email/).fill("avery.journey@example.com");
    await page.getByLabel(/When are you hoping to buy/).selectOption("asap");
    await page.getByRole("button", { name: "Send demo viewing request" }).dblclick();
    await expect(page).toHaveURL(/\/request\/success$/); // no reference or PII in the URL
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your viewing request is received");
    await expect(page.getByText(/Pending confirmation\. This is not yet an appointment/)).toBeVisible();
    await expect(page.getByText(/AER-[2-9A-Z]{6}/)).toBeVisible();
  });

  test("duplicate prevention: same home and email while a request is open", async ({ request, baseURL }) => {
    const d = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
    const body = { submissionKey: crypto.randomUUID(), propertyId: "AE-002", name: "Avery Journey", email: "Avery.Journey@example.com", preferredDate: d, timeWindow: "midday", consent: true };
    const headers = { origin: baseURL!, "content-type": "application/json" };
    const res = await request.post("/api/viewings", { data: body, headers });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ duplicate: "open-request", receipt: { status: "pending" } });
    const replay = await request.post("/api/viewings", { data: { ...body, propertyId: "AE-001" }, headers });
    expect(replay.status()).toBe(201);
    const again = await request.post("/api/viewings", { data: { ...body, propertyId: "AE-001" }, headers });
    expect(await again.json()).toMatchObject({ duplicate: "submission" });
    expect((await request.post("/api/viewings", { data: { ...body, submissionKey: crypto.randomUUID(), preferredDate: "2020-01-01" }, headers })).status()).toBe(422);
    expect((await request.post("/api/viewings", { data: body, headers: { ...headers, origin: "https://evil.example" } })).status()).toBe(403);
  });

  test("lead API: consent required, honeypot and cross-origin refused", async ({ request, baseURL }) => {
    const headers = { origin: baseURL!, "content-type": "application/json" };
    const ok = { submissionKey: crypto.randomUUID(), name: "Api Demo", email: "api.demo@example.com", consent: true };
    expect((await request.post("/api/leads", { data: { ...ok, consent: false }, headers })).status()).toBe(422);
    expect((await request.post("/api/leads", { data: { ...ok, isAdmin: true }, headers })).status()).toBe(422);
    expect((await request.post("/api/leads", { data: ok, headers: { ...headers, origin: "https://evil.example" } })).status()).toBe(403);
    const trap = await request.post("/api/leads", { data: { ...ok, website: "spam" }, headers });
    expect(trap.status()).toBe(422); // refused, and nothing is stored
  });

  test("admin pages and APIs reject unauthenticated access", async ({ page, request, baseURL }) => {
    for (const path of ["/admin", "/admin/leads", "/admin/viewings", "/admin/emails", "/admin/automation", "/admin/leads/00000000-0000-4000-8000-000000000000"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/login$/);
    }
    const h = { origin: baseURL!, "content-type": "application/json" };
    expect((await request.get("/api/admin/leads")).status()).toBe(401);
    expect((await request.get("/api/admin/export?type=viewings")).status()).toBe(401);
    expect((await request.patch("/api/admin/viewings/00000000-0000-4000-8000-000000000000", { data: { action: "confirm" }, headers: h })).status()).toBe(401);
    expect((await request.post("/api/admin/automation/retry-failed", { headers: h })).status()).toBe(401);
    expect((await request.post("/api/admin/follow-ups", { headers: h })).status()).toBe(401);
    expect((await request.get("/api/admin/leads", { headers: { cookie: "aurel_admin_session=forged-token" } })).status()).toBe(401);
    // n8n's inbound endpoint is closed unless its own secret is configured, and always needs a signature.
    expect((await request.post("/api/automation/follow-ups", { data: "{}", headers: { "content-type": "application/json" } })).status()).toBeGreaterThanOrEqual(401);
  });

  test("wrong password is refused with a generic message", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(E2E_ADMIN.email);
    await page.getByLabel("Password").fill("definitely-wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("main form").getByRole("alert")).toHaveText("Email or password is incorrect.");
  });

  test("admin: real counts, lead qualification, confirm the viewing, email preview, automation history", async ({ page, baseURL }) => {
    await login(page);
    const leads = page.getByRole("list", { name: "Lead qualification" });
    await expect(leads.getByRole("link", { name: /Total leads/ })).toContainText("1"); // one buyer, merged by email
    await expect(leads.getByRole("link", { name: /^Hot/ })).toContainText("1");
    await expect(page.getByRole("list", { name: "Viewing requests" }).getByRole("link", { name: /Pending confirmation/ })).toContainText("2");
    await expect(page.getByText("n8n workflows: simulated")).toBeVisible();
    await expect(page.getByText("Email: local mock outbox")).toBeVisible();

    // Lead detail: transparent reasons.
    await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Leads" }).click();
    await page.getByRole("link", { name: "Avery Journey" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Avery Journey");
    const why = page.getByRole("region", { name: "Why Hot" });
    await expect(why).toContainText("Requested a viewing");
    await expect(why).toContainText("+25");
    await expect(page.getByText(/^Opted in/).first()).toBeVisible();
    await page.getByLabel("Lead status").selectOption("in_review");
    await page.getByRole("button", { name: "Save status" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Status saved as In review." })).toBeVisible();

    // Confirm the Skyline viewing.
    await page.goto("/admin/viewings?status=pending&q=Skyline");
    await page.getByRole("row", { name: /The Skyline Penthouse/ }).getByRole("link").first().click();
    await expect(page.getByText(/the buyer has been told this is not yet an appointment/)).toBeVisible();
    await page.getByLabel(/Note to the buyer/).fill("An advisor will meet you in the lobby.");
    await page.getByRole("button", { name: "Confirm viewing" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Confirmed/ })).toBeVisible();
    await expect(page.getByText("Confirmed", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirm viewing" })).toHaveCount(0);

    // The confirmation email is in the mock outbox and previews safely.
    await expect(page.getByRole("link", { name: "Viewing confirmed" })).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await page.getByRole("link", { name: "Viewing confirmed" }).click();
    await expect(page.getByText("Mock outbox (not sent)").first()).toBeVisible();
    const frame = page.frameLocator("iframe[title^='Preview of the']");
    await expect(frame.getByText("Your viewing is confirmed")).toBeVisible();
    await expect(frame.getByText("An advisor will meet you in the lobby.")).toBeVisible();
    expect(await page.locator("iframe[title^='Preview of the']").getAttribute("sandbox")).toBe("");

    // Emails list: acknowledgement says pending.
    await page.goto("/admin/emails?template=viewing-ack");
    await expect(page.getByText(/pending confirmation/).first()).toBeVisible();

    // Automation history shows simulated events, honestly labelled.
    await page.goto("/admin/automation");
    const events = page.getByRole("table", { name: /n8n events/ });
    await expect(events.getByText("viewing.confirmed")).toBeVisible();
    await expect(events.getByText("Simulated (n8n off)").first()).toBeVisible();
    await page.getByRole("button", { name: "Run follow-up check now" }).click();
    await expect(page.getByRole("status").filter({ hasText: /follow-ups? queued/ })).toBeVisible();

    // Guards for a signed-in admin.
    const id = (await page.request.get("/api/admin/leads").then((r) => r.json())).leads[0].id as string;
    const h = { "content-type": "application/json" };
    expect((await page.request.patch(`/api/admin/leads/${id}`, { data: { status: "deleted" }, headers: { ...h, origin: baseURL! } })).status()).toBe(422);
    expect((await page.request.patch(`/api/admin/leads/${id}`, { data: { status: "closed" }, headers: { ...h, origin: "https://evil.example" } })).status()).toBe(403);
    expect((await page.request.get("/api/admin/leads/1%20OR%201=1")).status()).toBe(404);
    const detail = await (await page.request.get(`/api/admin/leads/${id}`)).json();
    expect(JSON.stringify(detail.emails)).not.toContain("<html");

    const csv = await page.request.get("/api/admin/export?type=leads&tier=hot");
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(await csv.text()).toContain("avery.journey@example.com");
    const vcsv = await page.request.get("/api/admin/export?type=viewings&status=confirmed");
    expect((await vcsv.text()).split("\n").filter(Boolean)).toHaveLength(2); // header + one confirmed

    await page.goto("/admin/leads?q=nobody-matches-this");
    await expect(page.getByText("No leads match")).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("unsubscribe needs a click and is honest about the result", async ({ page }) => {
    await page.goto("/unsubscribe?token=not-a-real-token-but-long-enough");
    await expect(page.getByRole("button", { name: "Unsubscribe from recommendations" })).toBeVisible();
    await page.getByRole("button", { name: "Unsubscribe from recommendations" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await page.goto("/unsubscribe");
    await expect(page.getByText(/This link is incomplete/)).toBeVisible();
  });

  test("public routes never expose lead data", async ({ page }) => {
    for (const path of ["/", "/properties", "/concierge", "/viewing", "/privacy", "/request/success", "/unsubscribe"]) {
      await page.goto(path);
      await expect(page.locator("body")).not.toContainText("avery.journey@example.com");
    }
  });
});
