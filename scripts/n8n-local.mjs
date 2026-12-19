#!/usr/bin/env node
/**
 * Start (or set up) the local n8n for Aurel Estates, wired to this app's .env.local.
 * Secrets are passed to n8n through its environment and never printed.
 *
 *   npm run n8n:local            start n8n on http://127.0.0.1:5678 (Ctrl+C to stop)
 *   npm run n8n:local -- import  (re)import automation/workflows/*.json and activate 1–5 (and 6)
 *
 * Needs n8n installed outside this project (N8N_HOME, default ~/.aurel-n8n) and Node 22
 * (NODE22_BIN, default ~/.aurel-node22/node_modules/node/bin). See docs/N8N_SETUP.md.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const env = {};
for (const line of fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const need = ["N8N_WEBHOOK_SECRET", "N8N_CALLBACK_SECRET"];
for (const k of need) if (!env[k] || env[k].length < 24) throw new Error(`${k} must be set in .env.local (24+ characters)`);

const N8N_HOME = process.env.N8N_HOME || path.join(os.homedir(), ".aurel-n8n");
const NODE22 = process.env.NODE22_BIN || path.join(os.homedir(), ".aurel-node22/node_modules/node/bin");
const n8nBin = path.join(N8N_HOME, "node_modules/.bin/n8n");
if (!fs.existsSync(n8nBin)) throw new Error(`n8n not found at ${n8nBin}. See docs/N8N_SETUP.md.`);

const appUrl = (env.APP_URL || "http://127.0.0.1:3000").replace("://localhost", "://127.0.0.1");
const childEnv = {
  ...process.env,
  PATH: `${NODE22}${path.delimiter}${process.env.PATH}`,
  N8N_USER_FOLDER: path.join(N8N_HOME, "data"),
  N8N_LISTEN_ADDRESS: "127.0.0.1",
  N8N_DIAGNOSTICS_ENABLED: "false",
  N8N_VERSION_NOTIFICATIONS_ENABLED: "false",
  N8N_PERSONALIZATION_ENABLED: "false",
  NODE_FUNCTION_ALLOW_BUILTIN: "crypto",
  N8N_BLOCK_ENV_ACCESS_IN_NODE: "false",
  AUREL_WEBHOOK_SECRET: env.N8N_WEBHOOK_SECRET,
  AUREL_CALLBACK_SECRET: env.N8N_CALLBACK_SECRET,
  AUREL_APP_URL: appUrl,
  // The app sends email itself (Resend SMTP). n8n's own email nodes stay in preview, and
  // could only ever send to the same test inbox.
  AUREL_EMAIL_MODE: "preview",
  AUREL_TEST_RECIPIENT: env.DEMO_TEST_RECIPIENT || "",
  AUREL_SHEETS_ENABLED: "false",
};

if (process.argv[2] === "import") {
  // n8n 1.123's CLI can crash (SIGSEGV) while exiting AFTER finishing its work. Accept that only
  // when its output shows the command completed; any other failure still stops the script.
  const run = (...args) => {
    try {
      return execFileSync(n8nBin, args, { env: childEnv, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) {
      const out = String(e.stdout ?? "");
      const done = args[0] === "list:workflow" ? /\|/.test(out) : /Successfully imported|Activating workflow|Deactivating workflow|update/i.test(out);
      if (e.signal === "SIGSEGV" && done) return out;
      throw new Error(`n8n ${args[0]} failed (${e.signal ?? e.status})`);
    }
  };
  const existing = new Map(
    run("list:workflow").split("\n").map((l) => l.split("|")).filter((p) => p.length === 2).map(([id, name]) => [name.trim(), id.trim()]),
  );
  const dir = path.join(root, "automation/workflows");
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const wf = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    const id = existing.get(wf.name);
    const tmp = path.join(os.tmpdir(), `aurel-wf-${process.pid}-${file}`);
    fs.writeFileSync(tmp, JSON.stringify(id ? { ...wf, id } : wf)); // same id → update in place, no duplicates
    run("import:workflow", `--input=${tmp}`);
    fs.rmSync(tmp);
  }
  const ids = new Map(run("list:workflow").split("\n").map((l) => l.split("|")).filter((p) => p.length === 2).map(([id, name]) => [name.trim(), id.trim()]));
  for (const [name, id] of ids) if (name.startsWith("Aurel Estates · ")) run("update:workflow", `--id=${id}`, "--active=true");
  console.log(`Imported and activated ${[...ids.keys()].filter((n) => n.startsWith("Aurel Estates · ")).length} Aurel workflows. Start n8n with: npm run n8n:local`);
} else {
  console.log(`Starting n8n on http://127.0.0.1:5678 (app: ${appUrl}). Ctrl+C to stop.`);
  const child = spawn(n8nBin, ["start"], { env: childEnv, stdio: "inherit" });
  child.on("exit", (code) => process.exit(code ?? 0));
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
}
