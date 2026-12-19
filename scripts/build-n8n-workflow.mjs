#!/usr/bin/env node
/**
 * Builds the six importable n8n (1.x) workflows in automation/workflows/.
 * Edit this script, not the JSON.
 *
 * The exports contain NO secrets and NO credential ids. Secrets, the sheet id
 * and the test inbox come from n8n environment variables; Google Sheets and
 * SMTP credentials are chosen in the n8n UI after import, and only if wanted.
 *
 * Every webhook workflow: verifies the HMAC signature, timestamp and single-use
 * nonce; validates the payload; deduplicates by the app's idempotency key;
 * keeps a PII-free execution log in workflow static data; and replies with
 * { ok: true, result } (or { ok: true, duplicate: true }) so the app can record
 * an honest state. Defaults are safe: nothing is written or sent.
 *
 *   node scripts/build-n8n-workflow.mjs
 */
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../automation/workflows");

// ---------------------------------------------------------------------------
// Shared code
// ---------------------------------------------------------------------------

const verifyCode = (events, validate) => String.raw`// Verify the HMAC signature, timestamp and nonce, then validate the payload.
// Needs NODE_FUNCTION_ALLOW_BUILTIN=crypto and AUREL_WEBHOOK_SECRET in n8n's environment.
const crypto = require('crypto');
const item = $input.first();
const headers = item.json.headers || {};
const secret = $env.AUREL_WEBHOOK_SECRET;
const fail = (httpStatus, error) => [{ json: { valid: false, httpStatus, error } }];
if (!secret) return fail(500, 'receiver not configured');

const ts = headers['x-aurel-timestamp'];
const nonce = headers['x-aurel-nonce'];
const sig = headers['x-aurel-signature'];
const raw = item.binary && item.binary.data
  ? Buffer.from(item.binary.data.data, 'base64').toString('utf8')
  : JSON.stringify(item.json.body);
if (!ts || !nonce || !sig || !/^\d{9,11}$/.test(ts) || !/^[a-f0-9]{32}$/.test(nonce)) return fail(401, 'missing signature');
if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return fail(401, 'stale timestamp');
const expected = Buffer.from('v1=' + crypto.createHmac('sha256', secret).update(ts + '.' + nonce + '.' + raw).digest('hex'));
const given = Buffer.from(String(sig));
if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return fail(401, 'bad signature');

// Replay protection. Static data persists only for executions of the ACTIVE workflow.
const store = $getWorkflowStaticData('global');
store.nonces = store.nonces || {};
const now = Date.now();
for (const [k, t] of Object.entries(store.nonces)) if (now - t > 600000) delete store.nonces[k];
if (store.nonces[nonce]) return fail(401, 'replayed request');
store.nonces[nonce] = now;

let body;
try { body = typeof item.json.body === 'object' && item.json.body ? item.json.body : JSON.parse(raw); } catch (e) { return fail(400, 'invalid json'); }
const EVENTS = ${JSON.stringify(events)};
const uuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
if (!body || !EVENTS.includes(body.eventType) || !uuid(body.eventId) || typeof body.idempotencyKey !== 'string' || body.idempotencyKey.length > 200) {
  return fail(422, 'invalid envelope');
}
const s = (v, n) => String(v == null ? '' : v).slice(0, n);
const email = (v) => typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const ref = (v) => typeof v === 'string' && /^AE[LR]-[A-Z0-9]{4,10}$/.test(v);
let data;
${validate}
store.processed = store.processed || {};
return [{ json: {
  valid: true,
  duplicate: Boolean(store.processed[body.idempotencyKey]),
  eventId: body.eventId, eventType: body.eventType, idempotencyKey: body.idempotencyKey,
  data,
} }];`;

const markCode = String.raw`// Remember the idempotency key (so a retry reports "duplicate") and log the run without personal data.
const v = $('Verify and validate').first().json;
const result = $input.first().json.result;
const store = $getWorkflowStaticData('global');
store.processed = store.processed || {};
store.processed[v.idempotencyKey] = Date.now();
const keys = Object.keys(store.processed);
if (keys.length > 2000) for (const k of keys.slice(0, keys.length - 2000)) delete store.processed[k];
store.log = (store.log || []).slice(-199);
store.log.push({ at: new Date().toISOString(), eventId: v.eventId, eventType: v.eventType, result });
return [{ json: { ok: true, result } }];`;

const result = (value) => `// Name the outcome reported back to the app.\nreturn [{ json: { result: ${value} } }];`;

// ---------------------------------------------------------------------------
// Node helpers
// ---------------------------------------------------------------------------

function factory(prefix) {
  let n = 0;
  const uid = () => `${prefix}-${String(++n).padStart(4, "0")}-4000-8000-000000000000`;
  const ifNode = (name, position, leftValue) => ({
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: "", typeValidation: "loose", version: 2 },
        conditions: [{ id: uid(), leftValue, rightValue: "", operator: { type: "boolean", operation: "true", singleValue: true } }],
        combinator: "and",
      },
      options: {},
    },
    id: uid(), name, type: "n8n-nodes-base.if", typeVersion: 2.2, position,
  });
  const code = (name, position, jsCode, extra = {}) => ({ parameters: { jsCode }, id: uid(), name, type: "n8n-nodes-base.code", typeVersion: 2, position, ...extra });
  const respond = (name, position, body, responseCode) => ({
    parameters: { respondWith: "json", responseBody: body, options: { responseCode } },
    id: uid(), name, type: "n8n-nodes-base.respondToWebhook", typeVersion: 1.1, position,
  });
  const webhook = (pathName) => ({
    parameters: { httpMethod: "POST", path: pathName, responseMode: "responseNode", options: { rawBody: true } },
    id: uid(), name: "Signed webhook", type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0, 300], webhookId: pathName,
  });
  const sheet = (name, position, tab, cols, match) => ({
    parameters: {
      operation: "appendOrUpdate",
      documentId: { __rl: true, value: "={{ $env.AUREL_SHEET_ID }}", mode: "id" },
      sheetName: { __rl: true, value: tab, mode: "name" },
      columns: {
        mappingMode: "defineBelow",
        value: cols,
        matchingColumns: [match],
        schema: Object.keys(cols).map((c) => ({ id: c, displayName: c, required: false, defaultMatch: c === match, display: true, type: "string", canBeUsedToMatch: true })),
      },
      options: {},
    },
    id: uid(), name, type: "n8n-nodes-base.googleSheets", typeVersion: 4.5, position,
    onError: "continueErrorOutput",
    notes: `Select your Google Sheets credential after import. Upserting by ${match} keeps retries idempotent.`,
  });
  const sendEmail = (name, position, subject, body, format) => ({
    parameters: {
      fromEmail: "={{ $env.AUREL_SENDER_EMAIL }}",
      toEmail: "={{ $env.AUREL_TEST_RECIPIENT }}",
      subject,
      emailFormat: format,
      ...(format === "html" ? { html: body } : { text: body }),
      options: { appendAttribution: false },
    },
    id: uid(), name, type: "n8n-nodes-base.emailSend", typeVersion: 2.1, position,
    onError: "continueErrorOutput",
    notes: "Sends ONLY to AUREL_TEST_RECIPIENT, never to an address from the payload. Select an SMTP credential after import.",
  });
  return { uid, ifNode, code, respond, webhook, sheet, sendEmail };
}

const link = (pairs) => {
  const out = {};
  for (const [from, ...targets] of pairs) out[from] = { main: targets.map((t) => (t ? t.map((node) => ({ node, type: "main", index: 0 })) : [])) };
  return out;
};

const wrap = (name, nodes, connections, settings = {}) => ({
  name,
  nodes,
  connections,
  active: false,
  // Successful executions can contain buyer contact details, so only failures are kept by default.
  settings: { executionOrder: "v1", saveDataSuccessExecution: "none", saveDataErrorExecution: "all", saveManualExecutions: false, ...settings },
  pinData: {},
  meta: { templateCredsSetupCompleted: false },
  tags: [],
});

/**
 * Standard webhook workflow:
 *   webhook → verify → valid? → already processed? → [body] → mark processed → respond ok
 * `body(f, x)` returns { nodes, links, entry, exits } with x = the x position to start at.
 */
function webhookWorkflow({ prefix, name, pathName, events, validate, body }) {
  const f = factory(prefix);
  const head = [
    f.webhook(pathName),
    f.code("Verify and validate", [220, 300], verifyCode(events, validate)),
    f.ifNode("Valid request?", [440, 300], "={{ $json.valid }}"),
    f.respond("Respond rejected", [660, 520], "={{ JSON.stringify({ ok: false, error: $json.error }) }}", "={{ $json.httpStatus }}"),
    f.ifNode("Already processed?", [660, 300], "={{ $json.duplicate }}"),
    f.respond("Respond duplicate", [880, 100], "={{ JSON.stringify({ ok: true, duplicate: true }) }}", 200),
  ];
  const b = body(f, 880);
  const tailX = Math.max(...b.nodes.map((n) => n.position[0])) + 220;
  const tail = [f.code("Mark processed and log", [tailX, 300], markCode), f.respond("Respond ok", [tailX + 220, 300], "={{ JSON.stringify($json) }}", 200)];
  const connections = link([
    ["Signed webhook", ["Verify and validate"]],
    ["Verify and validate", ["Valid request?"]],
    ["Valid request?", ["Already processed?"], ["Respond rejected"]],
    ["Already processed?", ["Respond duplicate"], [b.entry]],
    ...b.links,
    ...b.exits.map((e) => [e, ["Mark processed and log"]]),
    ["Mark processed and log", ["Respond ok"]],
  ]);
  return wrap(name, [...head, ...b.nodes, ...tail], connections);
}

/** Optional Google Sheets upsert, skipped unless AUREL_SHEETS_ENABLED=true. */
const sheetBody = (tab, cols, match, fallbackResult) => (f, x) => ({
  nodes: [
    f.ifNode("Sheets enabled?", [x, 360], "={{ $env.AUREL_SHEETS_ENABLED === 'true' }}"),
    f.sheet(`Upsert ${tab} row (by ${match})`, [x + 220, 260], tab, cols, match),
    f.respond("Respond sheet failed", [x + 440, 480], "={{ JSON.stringify({ ok: false, error: 'sheet write failed' }) }}", 500),
    f.code("Result: recorded", [x + 440, 260], result("'recorded'")),
    f.code("Result: logged", [x + 220, 460], result(fallbackResult)),
  ],
  entry: "Sheets enabled?",
  links: [
    ["Sheets enabled?", [`Upsert ${tab} row (by ${match})`], ["Result: logged"]],
    [`Upsert ${tab} row (by ${match})`, ["Result: recorded"], ["Respond sheet failed"]],
  ],
  exits: ["Result: recorded", "Result: logged"],
});

/** Optional test-inbox email, sent only if AUREL_EMAIL_MODE=test and AUREL_TEST_RECIPIENT is set. */
const emailBody = (prep, subject, bodyExpr, format, sentResult) => (f, x) => ({
  nodes: [
    f.code("Prepare message", [x, 300], prep),
    f.ifNode("Send to test inbox?", [x + 220, 300], "={{ $env.AUREL_EMAIL_MODE === 'test' && /^[^\\s@]+@[^\\s@]+$/.test($env.AUREL_TEST_RECIPIENT || '') }}"),
    f.sendEmail("Send to TEST inbox only", [x + 440, 200], subject, bodyExpr, format),
    f.respond("Respond send failed", [x + 660, 460], "={{ JSON.stringify({ ok: false, error: 'smtp send failed' }) }}", 502),
    f.code(`Result: ${sentResult}`, [x + 660, 200], result(`'${sentResult}'`)),
    f.code("Result: previewed", [x + 440, 420], result("'previewed'")),
  ],
  entry: "Prepare message",
  links: [
    ["Prepare message", ["Send to test inbox?"]],
    ["Send to test inbox?", ["Send to TEST inbox only"], ["Result: previewed"]],
    ["Send to TEST inbox only", [`Result: ${sentResult}`], ["Respond send failed"]],
  ],
  exits: [`Result: ${sentResult}`, "Result: previewed"],
});

// ---------------------------------------------------------------------------
// 1. New lead capture
// ---------------------------------------------------------------------------

const leadCapture = webhookWorkflow({
  prefix: "aurel001",
  name: "Aurel Estates · 1 · New lead capture",
  pathName: "aurel-lead-capture",
  events: ["lead.captured"],
  validate: String.raw`const l = body.lead;
if (!l || !uuid(l.id) || !ref(l.reference) || !email(l.email) || !['concierge', 'viewing'].includes(l.source)) return fail(422, 'invalid lead');
const tags = Array.isArray(l.lifestyle) ? l.lifestyle.filter((t) => /^[a-z-]{2,20}$/.test(t)).slice(0, 12) : [];
const homes = Array.isArray(l.interestedPropertyIds) ? l.interestedPropertyIds.filter((p) => /^AE-\d{3}$/.test(p)).slice(0, 6) : [];
data = {
  id: l.id, reference: l.reference, name: s(l.name, 80), email: s(l.email, 254), source: l.source,
  city: s(l.city, 20), propertyType: s(l.propertyType, 20), budgetUsd: Number.isInteger(l.budgetUsd) ? l.budgetUsd : '',
  minBedrooms: Number.isInteger(l.minBedrooms) ? l.minBedrooms : '', timeline: s(l.timeline, 10),
  lifestyle: tags.join(', '), homes: homes.join(', '), marketingConsent: l.marketingConsent === true ? 'yes' : 'no', createdAt: s(l.createdAt, 30),
};`,
  body: sheetBody(
    "Leads",
    {
      "Lead ID": "={{ $('Verify and validate').first().json.data.id }}",
      Reference: "={{ $('Verify and validate').first().json.data.reference }}",
      Name: "={{ $('Verify and validate').first().json.data.name }}",
      Email: "={{ $('Verify and validate').first().json.data.email }}",
      Source: "={{ $('Verify and validate').first().json.data.source }}",
      City: "={{ $('Verify and validate').first().json.data.city }}",
      Type: "={{ $('Verify and validate').first().json.data.propertyType }}",
      Budget: "={{ $('Verify and validate').first().json.data.budgetUsd }}",
      Bedrooms: "={{ $('Verify and validate').first().json.data.minBedrooms }}",
      Timeline: "={{ $('Verify and validate').first().json.data.timeline }}",
      Lifestyle: "={{ $('Verify and validate').first().json.data.lifestyle }}",
      Homes: "={{ $('Verify and validate').first().json.data.homes }}",
      "Follow-up consent": "={{ $('Verify and validate').first().json.data.marketingConsent }}",
      Received: "={{ $('Verify and validate').first().json.data.createdAt }}",
    },
    "Lead ID",
    "'logged'",
  ),
});

// ---------------------------------------------------------------------------
// 2. Lead qualification
// ---------------------------------------------------------------------------

const qualification = webhookWorkflow({
  prefix: "aurel002",
  name: "Aurel Estates · 2 · Lead qualification",
  pathName: "aurel-lead-qualification",
  events: ["lead.qualified"],
  validate: String.raw`const l = body.lead;
if (!l || !uuid(l.id) || !ref(l.reference) || !['hot', 'warm', 'cold'].includes(l.tier) || !Number.isInteger(l.score) || l.score < 0 || l.score > 100) return fail(422, 'invalid qualification');
const reasons = Array.isArray(l.reasons) ? l.reasons.slice(0, 10).map((r) => s(r && r.label, 80) + ' (+' + (Number(r && r.points) || 0) + ')') : [];
data = { id: l.id, reference: l.reference, tier: l.tier, score: l.score, reasons: reasons.join('; '), dashboardUrl: s(body.dashboardUrl, 300) };`,
  body: sheetBody(
    "Leads",
    {
      "Lead ID": "={{ $('Verify and validate').first().json.data.id }}",
      Tier: "={{ $('Verify and validate').first().json.data.tier }}",
      Score: "={{ $('Verify and validate').first().json.data.score }}",
      "Score reasons": "={{ $('Verify and validate').first().json.data.reasons }}",
    },
    "Lead ID",
    "'qualified-' + $('Verify and validate').first().json.data.tier",
  ),
});

// ---------------------------------------------------------------------------
// 3. Viewing request notifications (requested / confirmed / cancelled)
// ---------------------------------------------------------------------------

const viewings = webhookWorkflow({
  prefix: "aurel003",
  name: "Aurel Estates · 3 · Viewing request notifications",
  pathName: "aurel-viewing-notifications",
  events: ["viewing.requested", "viewing.confirmed", "viewing.cancelled"],
  validate: String.raw`const v = body.viewing;
if (!v || !uuid(v.id) || !ref(v.reference) || !/^AE-\d{3}$/.test(v.propertyId) || !/^\d{4}-\d{2}-\d{2}$/.test(v.preferredDate)
  || !['morning', 'midday', 'afternoon'].includes(v.timeWindow) || !['pending', 'confirmed', 'cancelled'].includes(v.status)) return fail(422, 'invalid viewing');
// A "requested" event must never describe a confirmed appointment.
if (body.eventType === 'viewing.requested' && v.status !== 'pending') return fail(422, 'requested viewing must be pending');
data = {
  id: v.id, reference: v.reference, propertyId: v.propertyId, propertyName: s(v.propertyName, 80), preferredDate: v.preferredDate,
  timeWindow: v.timeWindow, status: v.status, leadReference: body.lead && ref(body.lead.reference) ? body.lead.reference : '',
  tier: body.lead ? s(body.lead.tier, 5) : '', dashboardUrl: s(body.dashboardUrl, 300),
};`,
  body: sheetBody(
    "Viewings",
    {
      "Viewing ID": "={{ $('Verify and validate').first().json.data.id }}",
      Reference: "={{ $('Verify and validate').first().json.data.reference }}",
      "Lead reference": "={{ $('Verify and validate').first().json.data.leadReference }}",
      Home: "={{ $('Verify and validate').first().json.data.propertyName }}",
      Date: "={{ $('Verify and validate').first().json.data.preferredDate }}",
      Window: "={{ $('Verify and validate').first().json.data.timeWindow }}",
      Status: "={{ $('Verify and validate').first().json.data.status }}",
    },
    "Viewing ID",
    "'logged'",
  ),
});

// ---------------------------------------------------------------------------
// 4. Email delivery (used when the app runs with EMAIL_TRANSPORT=n8n)
// ---------------------------------------------------------------------------

const emailDelivery = webhookWorkflow({
  prefix: "aurel004",
  name: "Aurel Estates · 4 · Email delivery",
  pathName: "aurel-email-delivery",
  events: ["email.send"],
  validate: String.raw`const m = body.email;
const TEMPLATES = ['welcome', 'viewing-ack', 'viewing-confirmed', 'viewing-cancelled', 'recommendations', 'follow-up', 'admin-viewing-request'];
if (!m || !uuid(m.id) || !TEMPLATES.includes(m.template) || !email(m.to) || typeof m.subject !== 'string' || m.subject.length > 200
  || typeof m.html !== 'string' || m.html.length > 200000 || typeof m.text !== 'string' || m.text.length > 50000) return fail(422, 'invalid email');
data = { id: m.id, template: m.template, category: s(m.category, 20), subject: m.subject, html: m.html, text: m.text };`,
  body: emailBody(
    "// The app already redirects demo mail to its test inbox; this workflow sends only to AUREL_TEST_RECIPIENT as a second guard.\nreturn [{ json: $('Verify and validate').first().json.data }];",
    "={{ $json.subject }}",
    "={{ $json.html }}",
    "html",
    "sent",
  ),
});

// ---------------------------------------------------------------------------
// 5. Admin notifications (Hot lead alerts)
// ---------------------------------------------------------------------------

const adminAlerts = webhookWorkflow({
  prefix: "aurel005",
  name: "Aurel Estates · 5 · Admin notifications",
  pathName: "aurel-admin-notifications",
  events: ["admin.alert"],
  validate: String.raw`const l = body.lead;
if (!l || !uuid(l.id) || !ref(l.reference) || l.tier !== 'hot' || !Number.isInteger(l.score)) return fail(422, 'invalid alert');
const reasons = Array.isArray(l.reasons) ? l.reasons.slice(0, 10).map((r) => '- ' + s(r && r.label, 80) + ' (+' + (Number(r && r.points) || 0) + ')') : [];
data = { reference: l.reference, score: l.score, timeline: s(l.timeline, 10), reasons, dashboardUrl: s(body.dashboardUrl, 300) };`,
  body: emailBody(
    String.raw`// Internal alert: a reference and a dashboard link, no buyer contact details.
const d = $('Verify and validate').first().json.data;
const text = ['A lead has qualified as Hot.', '', 'Lead: ' + d.reference, 'Score: ' + d.score, '', 'Why:', ...d.reasons, '', 'Open in the dashboard: ' + d.dashboardUrl, '', 'Aurel Estates (fictional demo)'].join('\n');
return [{ json: { subject: '[Aurel demo] Hot lead ' + d.reference, text } }];`,
    "={{ $json.subject }}",
    "={{ $json.text }}",
    "text",
    "notified",
  ),
});

// ---------------------------------------------------------------------------
// 6. Buyer follow-ups (scheduled; the app decides who is due, with consent)
// ---------------------------------------------------------------------------

const followUpCode = String.raw`// Ask the app to send due follow-up reminders. The app applies the consent and
// opt-out rules, so they live in one place. Each attempt is freshly signed with
// AUREL_CALLBACK_SECRET (= the app's N8N_CALLBACK_SECRET) and a new nonce.
const crypto = require('crypto');
const secret = $env.AUREL_CALLBACK_SECRET;
const base = String($env.AUREL_APP_URL || '').replace(/\/+$/, '');
if (!secret || secret.length < 24) throw new Error('AUREL_CALLBACK_SECRET is not set (24+ characters)');
// https anywhere; plain http only to this machine. (The Code sandbox has no URL class, so a strict pattern is used.)
const allowed = /^https:\/\/[a-z0-9.-]+(:\d{1,5})?(\/[\w.~-]*)*$/i.test(base) || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?(\/[\w.~-]*)*$/i.test(base);
if (!allowed) throw new Error('AUREL_APP_URL must be https, or http://localhost / 127.0.0.1, with no credentials or query');
const url = base + '/api/automation/follow-ups';

const body = JSON.stringify({ trigger: 'n8n-schedule', at: new Date().toISOString() });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 'not attempted';
for (let attempt = 1; attempt <= 3; attempt++) {
  const ts = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomBytes(16).toString('hex');
  const signature = 'v1=' + crypto.createHmac('sha256', secret).update(ts + '.' + nonce + '.' + body).digest('hex');
  try {
    const res = await this.helpers.httpRequest({
      method: 'POST', url, body, json: false, returnFullResponse: true, ignoreHttpStatusErrors: true, timeout: 15000,
      headers: { 'content-type': 'application/json', 'x-aurel-timestamp': String(ts), 'x-aurel-nonce': nonce, 'x-aurel-signature': signature },
    });
    let reply = {};
    try { reply = typeof res.body === 'string' ? JSON.parse(res.body) : res.body; } catch (e) {}
    if (res.statusCode >= 200 && res.statusCode < 300 && reply.ok === true) {
      const store = $getWorkflowStaticData('global');
      store.log = (store.log || []).slice(-199);
      store.log.push({ at: new Date().toISOString(), result: 'completed', queued: reply.queued, attempts: attempt });
      return [{ json: { ok: true, queued: reply.queued, attempts: attempt } }];
    }
    last = 'HTTP ' + res.statusCode;
    if (res.statusCode < 500 && res.statusCode !== 429) break; // 4xx: fix configuration, do not retry
  } catch (e) {
    last = 'network error';
  }
  if (attempt < 3) await sleep(attempt * 2000);
}
const store = $getWorkflowStaticData('global');
store.log = (store.log || []).slice(-199);
store.log.push({ at: new Date().toISOString(), result: 'failed', detail: last });
throw new Error('Follow-up check failed: ' + last); // marks the execution failed, so it is saved and visible`;

function followUps() {
  const f = factory("aurel006");
  const nodes = [
    {
      parameters: { rule: { interval: [{ field: "days", triggerAtHour: 10 }] } },
      id: f.uid(), name: "Every day at 10:00", type: "n8n-nodes-base.scheduleTrigger", typeVersion: 1.2, position: [0, 300],
    },
    { parameters: {}, id: f.uid(), name: "Run now (manual test)", type: "n8n-nodes-base.manualTrigger", typeVersion: 1, position: [0, 500] },
    f.code("Ask the app to send due follow-ups", [240, 380], followUpCode),
  ];
  const connections = link([
    ["Every day at 10:00", ["Ask the app to send due follow-ups"]],
    ["Run now (manual test)", ["Ask the app to send due follow-ups"]],
  ]);
  // This workflow carries no personal data, so successful runs are kept as the execution log.
  return wrap("Aurel Estates · 6 · Buyer follow-ups (scheduled)", nodes, connections, { saveDataSuccessExecution: "all", timezone: "America/Chicago" });
}

// ---------------------------------------------------------------------------

const WORKFLOWS = {
  "1-lead-capture.json": leadCapture,
  "2-lead-qualification.json": qualification,
  "3-viewing-notifications.json": viewings,
  "4-email-delivery.json": emailDelivery,
  "5-admin-notifications.json": adminAlerts,
  "6-buyer-follow-ups.json": followUps(),
};

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const [file, wf] of Object.entries(WORKFLOWS)) {
  // Sanity: every connection must point at a node that exists.
  const names = new Set(wf.nodes.map((n) => n.name));
  for (const [from, c] of Object.entries(wf.connections)) {
    if (!names.has(from)) throw new Error(`${file}: unknown source node ${from}`);
    for (const out of c.main) for (const t of out) if (!names.has(t.node)) throw new Error(`${file}: unknown target node ${t.node}`);
  }
  fs.writeFileSync(path.join(OUT_DIR, file), JSON.stringify(wf, null, 2) + "\n");
  console.log(`Wrote automation/workflows/${file} (${wf.nodes.length} nodes)`);
}
