#!/usr/bin/env node
/**
 * Local stand-in for the six n8n workflows, for development and tests only.
 * Same contract as automation/workflows/*.json: verifies the HMAC signature,
 * timestamp and nonce replay, deduplicates by idempotency key, and replies
 * { ok: true, result } or { ok: true, duplicate: true }. It never sends email
 * and never writes anywhere; received payloads are kept in memory only.
 *
 *   N8N_WEBHOOK_SECRET=... MOCK_N8N_MODE=ok node scripts/mock-n8n.mjs
 *   modes: ok | fail | timeout | flaky (fails twice, then ok) | reject
 *   control: POST /__mode {"mode":"fail"}   GET /__state   POST /__reset
 */
import http from "node:http";
import { createHmac, timingSafeEqual } from "node:crypto";

const PORT = Number(process.env.MOCK_N8N_PORT || 5679);
const SECRET = process.env.N8N_WEBHOOK_SECRET || "";
let mode = process.env.MOCK_N8N_MODE || "ok";
if (!SECRET) {
  console.error("Set N8N_WEBHOOK_SECRET (any local test value) before starting the mock.");
  process.exit(1);
}

/** path → event types accepted and the result each workflow reports in its default (safe) configuration */
const ROUTES = {
  "aurel-lead-capture": { events: ["lead.captured"], result: () => "logged" },
  "aurel-lead-qualification": { events: ["lead.qualified"], result: (b) => `qualified-${b.lead?.tier}` },
  "aurel-viewing-notifications": { events: ["viewing.requested", "viewing.confirmed", "viewing.cancelled"], result: () => "logged" },
  "aurel-email-delivery": { events: ["email.send"], result: () => "previewed" },
  "aurel-admin-notifications": { events: ["admin.alert"], result: () => "previewed" },
};

const seenNonces = new Map();
let processed = new Set();
let received = [];
let flakyCount = 0;

function verify(ts, nonce, body, sig) {
  if (!ts || !nonce || !sig || !/^\d{9,11}$/.test(ts) || !/^[a-f0-9]{32}$/.test(nonce)) return "missing signature";
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return "stale timestamp";
  const expected = Buffer.from("v1=" + createHmac("sha256", SECRET).update(`${ts}.${nonce}.${body}`).digest("hex"));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return "bad signature";
  if (seenNonces.has(nonce)) return "replayed request";
  seenNonces.set(nonce, Date.now());
  for (const [k, t] of seenNonces) if (Date.now() - t > 600_000) seenNonces.delete(k);
  return null;
}

const readBody = (req, cb) => {
  let b = "";
  req.on("data", (c) => {
    b += c;
    if (b.length > 300_000) req.destroy();
  });
  req.on("end", () => cb(b));
};

const server = http.createServer((req, res) => {
  const send = (status, obj) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(obj));
  };
  if (req.method === "POST" && req.url === "/__mode") {
    return readBody(req, (b) => {
      mode = JSON.parse(b).mode;
      flakyCount = 0;
      send(200, { mode });
    });
  }
  if (req.method === "POST" && req.url === "/__reset") {
    processed = new Set();
    received = [];
    mode = "ok";
    flakyCount = 0;
    return send(200, { ok: true });
  }
  if (req.method === "GET" && req.url === "/__state") return send(200, { mode, processed: [...processed], received });

  const m = req.method === "POST" && req.url?.match(/^\/webhook\/([a-z-]+)$/);
  const route = m && ROUTES[m[1]];
  if (!route) return send(404, { ok: false, error: "not found" });

  readBody(req, (body) => {
    const problem = verify(req.headers["x-aurel-timestamp"], req.headers["x-aurel-nonce"], body, req.headers["x-aurel-signature"]);
    if (problem) return send(401, { ok: false, error: problem });
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return send(400, { ok: false, error: "invalid json" });
    }
    if (!route.events.includes(payload?.eventType) || typeof payload.idempotencyKey !== "string") return send(422, { ok: false, error: "invalid envelope" });
    received.push({ path: m[1], payload });

    if (mode === "timeout") return; // never respond
    if (mode === "fail") return send(500, { ok: false, error: "simulated failure" });
    if (mode === "reject") return send(422, { ok: false, error: "simulated validation error" });
    if (mode === "flaky" && flakyCount++ < 2) return send(503, { ok: false, error: "simulated transient failure" });

    if (processed.has(payload.idempotencyKey)) return send(200, { ok: true, duplicate: true });
    processed.add(payload.idempotencyKey);
    send(200, { ok: true, result: route.result(payload) });
  });
});

server.listen(PORT, "127.0.0.1", () => console.log(`mock n8n listening on http://127.0.0.1:${PORT}/webhook/<workflow> (mode: ${mode})`));
