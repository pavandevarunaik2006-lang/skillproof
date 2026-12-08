import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end smoke test (PRD "Testing": Playwright). Runs against the full Docker Compose stack
 * with the fake LLM; CI starts it (see .github/workflows/ci.yml). Locally:
 *   docker compose up --build -d   then   npm run e2e
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 30_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
