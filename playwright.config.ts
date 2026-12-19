import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against the PRODUCTION build (`npm run build` first)
 * on port 3200, with a throwaway database in data/e2e and a test-only admin.
 */
export const E2E_ADMIN = { email: "e2e-admin@example.com", password: "e2e-only-password-not-for-real-use" };
const PORT = 3200;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `node scripts/e2e-prepare.mjs && npx next start -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_PATH: "data/e2e/aurel.e2e.db",
      // Process env overrides .env.local: tests never send real email, call n8n or use the AI key.
      AUTOMATION_MODE: "simulate",
      EMAIL_TRANSPORT: "mock",
      SMTP_PASS: "",
      GROQ_API_KEY: "",
      N8N_CALLBACK_SECRET: "",
      APP_URL: `http://127.0.0.1:${PORT}`,
      ADMIN_EMAIL: E2E_ADMIN.email,
      ADMIN_PASSWORD: E2E_ADMIN.password,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
