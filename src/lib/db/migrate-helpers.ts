import type Database from "better-sqlite3";
import { randomBytes, randomUUID } from "node:crypto";
import { PROPERTIES } from "@/data/properties";
import { qualifyLead } from "@/lib/domain/qualification";

const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export function newCode(prefix: string): string {
  return prefix + Array.from(randomBytes(6), (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("");
}
export const newUnsubscribeToken = () => randomBytes(24).toString("base64url");

/**
 * Migration 2 data step: create one buyer lead per distinct email among the
 * migrated viewing requests, scored with the current qualification rules.
 */
export function leadFromViewingRows(db: Database.Database) {
  const rows = db
    .prepare("SELECT id, name, email, phone, budget_usd, property_id, consent_at, created_at, updated_at FROM viewing_requests ORDER BY created_at")
    .all() as { id: string; name: string; email: string; phone: string | null; budget_usd: number | null; property_id: string; consent_at: string; created_at: string; updated_at: string }[];
  const byEmail = new Map<string, typeof rows>();
  for (const r of rows) byEmail.set(r.email, [...(byEmail.get(r.email) ?? []), r]);

  const insert = db.prepare(`INSERT INTO leads (id, reference, name, email, phone, budget_usd, interested_property_ids, source, tier, score, score_reasons,
    contact_consent_at, unsubscribe_token, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'viewing', ?, ?, ?, ?, ?, ?, ?)`);
  const link = db.prepare("UPDATE viewing_requests SET lead_id = ? WHERE id = ?");
  for (const [email, list] of byEmail) {
    const first = list[0];
    const last = list[list.length - 1];
    const budget = list.map((r) => r.budget_usd).filter((b): b is number => b != null).at(-1) ?? null;
    const phone = list.map((r) => r.phone).filter(Boolean).at(-1) ?? null;
    const q = qualifyLead({
      timeline: null,
      viewingRequested: true,
      budgetUsd: budget,
      matchingHomes: budget ? PROPERTIES.filter((p) => p.priceUsd <= budget).length : 0,
      phoneProvided: Boolean(phone),
    });
    const id = randomUUID();
    insert.run(id, newCode("AEL-"), last.name, email, phone, budget, JSON.stringify([...new Set(list.map((r) => r.property_id))]),
      q.tier, q.score, JSON.stringify(q.reasons), first.consent_at, newUnsubscribeToken(), first.created_at, last.updated_at);
    for (const r of list) link.run(id, r.id);
  }
}
