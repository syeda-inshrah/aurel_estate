import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { PROPERTIES } from "@/data/properties";
import { MIGRATIONS } from "@/lib/db/migrations";
import { createRepository, openDatabase } from "@/lib/db/sqlite";
import { submitViewing } from "@/lib/leads/service";
import { tempDbPath, tempRepo, validInput } from "./helpers";

describe("SQLite repository", () => {
  it("migrates idempotently to the current schema and seeds the six homes", () => {
    const file = tempDbPath();
    openDatabase(file).close();
    const repo = createRepository(openDatabase(file)); // second open: no repeated migration
    const rows = repo.db.prepare("SELECT id, slug, price_usd FROM properties ORDER BY id").all();
    expect(rows).toEqual(PROPERTIES.map((p) => ({ id: p.id, slug: p.slug, price_usd: p.priceUsd })));
    expect(repo.db.prepare("SELECT MAX(version) AS v, COUNT(*) AS n FROM schema_migrations").get()).toEqual({ v: MIGRATIONS.length, n: MIGRATIONS.length });
    expect(repo.db.pragma("foreign_key_check")).toEqual([]);
  });

  it("migrates version-1 data: one lead per email, viewings linked, old states mapped honestly", () => {
    const file = tempDbPath();
    const raw = new Database(file);
    raw.exec("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)");
    raw.exec(MIGRATIONS[0].sql);
    raw.prepare("INSERT INTO schema_migrations VALUES (1, 'initial', ?)").run(new Date().toISOString());
    raw.exec(`INSERT INTO properties (id, slug, name, city, type, price_usd, bedrooms, bathrooms, area_sqft, description, amenities, image_paths, featured)
              VALUES ('AE-002','s','n','Austin','Condo',1,1,1,1,'d','[]','[]',0), ('AE-006','t','n','Austin','House',1,1,1,1,'d','[]','[]',0)`);
    const ins = raw.prepare(`INSERT INTO leads (id, reference, property_id, name, email, budget_usd, preferred_date, time_window, status, automation_status, submission_key, consent_at, created_at, updated_at)
                             VALUES (?, ?, ?, 'Old Demo', ?, ?, '2027-01-05', 'morning', ?, ?, ?, '2026-12-01T00:00:00Z', ?, ?)`);
    ins.run("11111111-1111-4111-8111-111111111111", "AER-AAAAAA", "AE-002", "old@example.com", 1200000, "new", "previewed", "k1", "2026-12-01T00:00:00Z", "2026-12-01T00:00:00Z");
    ins.run("22222222-2222-4222-8222-222222222222", "AER-BBBBBB", "AE-006", "old@example.com", null, "closed", "failed", "k2", "2026-12-02T00:00:00Z", "2026-12-02T00:00:00Z");
    raw.prepare("INSERT INTO automation_events VALUES ('e1', '11111111-1111-4111-8111-111111111111', 'lead.created', 'lead.created:x', 'previewed', 1, NULL, 'a', 'a')").run();
    raw.close();

    const repo = createRepository(openDatabase(file));
    const leads = repo.listLeads();
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ email: "old@example.com", source: "viewing", marketingConsent: false });
    const viewings = repo.listViewings({ leadId: leads[0].id });
    expect(viewings.map((v) => v.status).sort()).toEqual(["cancelled", "pending"]);
    expect(repo.listJobs()[0]).toMatchObject({ eventType: "viewing.requested", state: "delivered" });
    expect(repo.db.pragma("foreign_key_check")).toEqual([]);
  });

  it("persists across a restart", () => {
    const file = tempDbPath();
    const r1 = createRepository(openDatabase(file));
    const r = submitViewing(r1, validInput());
    r1.updateLead(r.viewing.leadId!, { status: "in_review" });
    r1.db.close();
    const r2 = createRepository(openDatabase(file));
    expect(r2.getLead(r.viewing.leadId!)?.status).toBe("in_review");
    expect(r2.stats().leads.byStatus).toMatchObject({ in_review: 1 });
  });

  it("database constraints reject invalid statuses, tiers and unknown homes", () => {
    const repo = tempRepo();
    const r = submitViewing(repo, validInput());
    expect(() => repo.updateLead(r.viewing.leadId!, { status: "bogus" as never })).toThrow(/CHECK constraint/);
    expect(() => repo.updateLead(r.viewing.leadId!, { tier: "lukewarm" as never })).toThrow(/CHECK constraint/);
    expect(() => submitViewing(repo, { ...validInput({ email: "x@example.com" }), propertyId: "AE-999" })).toThrow(/FOREIGN KEY/);
    expect(repo.updateLead("00000000-0000-4000-8000-000000000000", { status: "closed" })).toBeNull();
  });

  it("only allowed viewing transitions happen, atomically", () => {
    const repo = tempRepo();
    const { viewing } = submitViewing(repo, validInput());
    expect(repo.transitionViewing(viewing.id, ["pending"], "confirmed", null)?.status).toBe("confirmed");
    expect(repo.transitionViewing(viewing.id, ["pending"], "confirmed", null)).toBeNull();
    expect(repo.transitionViewing(viewing.id, ["pending", "confirmed"], "cancelled", "note")?.statusNote).toBe("note");
  });

  it("filters and searches safely (LIKE wildcards are escaped, no injection)", () => {
    const repo = tempRepo();
    submitViewing(repo, validInput({ name: "Alpha Demo", email: "alpha@example.com" }));
    const b = submitViewing(repo, validInput({ name: "Beta Demo", email: "beta@example.com", propertyId: "AE-006" }));
    repo.updateLead(b.viewing.leadId!, { status: "closed" });
    expect(repo.listLeads({ q: "alpha" }).map((l) => l.name)).toEqual(["Alpha Demo"]);
    expect(repo.listLeads({ status: "closed" })).toHaveLength(1);
    expect(repo.listLeads({ q: "%" })).toHaveLength(0);
    expect(repo.listLeads({ q: "' OR 1=1 --" })).toHaveLength(0);
    expect(repo.listViewings({ q: "beta" })).toHaveLength(1);
    expect(repo.listViewings({ status: "pending" })).toHaveLength(2);
  });

  it("job and email idempotency keys are unique: enqueueing twice is a no-op", () => {
    const repo = tempRepo();
    expect(repo.enqueueJob("admin.alert", "k:1", {})).not.toBeNull();
    expect(repo.enqueueJob("admin.alert", "k:1", {})).toBeNull();
    expect(repo.listJobs()).toHaveLength(1);
  });

  it("nonces are single-use", () => {
    const repo = tempRepo();
    expect(repo.useNonce("a".repeat(32))).toBe(true);
    expect(repo.useNonce("a".repeat(32))).toBe(false);
  });

  it("sessions expire, and reset removes buyer data but keeps homes and admins", () => {
    const repo = tempRepo();
    repo.upsertAdmin("owner@example.com", "hash");
    const admin = repo.getAdminByEmail("OWNER@example.com")!;
    repo.createSession("t1", admin.id, new Date(Date.now() + 60_000));
    repo.createSession("t2", admin.id, new Date(Date.now() - 1));
    expect(repo.getSession("t1")?.email).toBe("owner@example.com");
    expect(repo.getSession("t2")).toBeNull();
    submitViewing(repo, validInput());
    expect(repo.resetDemoData()).toEqual({ leads: 1, viewings: 1 });
    const st = repo.stats();
    expect([st.leads.total, st.viewings.total, st.emails.total, st.jobs.total]).toEqual([0, 0, 0, 0]);
    expect(repo.getSession("t1")).toBeNull();
    expect(repo.adminCount()).toBe(1);
    expect((repo.db.prepare("SELECT COUNT(*) AS n FROM properties").get() as { n: number }).n).toBe(6);
  });
});
