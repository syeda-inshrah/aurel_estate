#!/usr/bin/env node
/** Fresh, isolated database for end-to-end tests, with a test-only admin account. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("data/e2e");
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
execFileSync(process.execPath, [path.resolve("node_modules/tsx/dist/cli.mjs"), "scripts/admin-create.ts"], {
  env: { ...process.env, DATABASE_PATH: path.join(dir, "aurel.e2e.db") },
  stdio: "inherit",
});
