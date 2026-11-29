import { defineConfig, devices } from "@playwright/test";
import { fileURLToPath } from "node:url";
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: { baseURL: "http://127.0.0.1:3011", trace: "retain-on-failure" },
  webServer: {
    command: "node infrastructure/scripts/e2e-server.mjs",
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: "http://127.0.0.1:3011/api/v1/health",
    timeout: 60000,
    reuseExistingServer: false,
  },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],
});
