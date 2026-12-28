import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// The signed-in fixture (e2e/fixtures/auth.ts) needs the same database and secret as the app, which reads
// .env.local itself. Variables already set in the environment (as in CI) win. With DEVICE_COPY_ENABLED=true the screens show the copy on
// the device, and the tests of that run too.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // The machines of CI are slow, and changes are saved one at a time, so a long test there can need more than Playwright's
  // usual 30 and 5 seconds.
  timeout: process.env.CI ? 90_000 : 30_000,
  expect: { timeout: process.env.CI ? 20_000 : 5_000 },
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    ? // `list` prints each test with its time as it ends, so a job that is stopped still shows how far it came.
      [["github"], ["list"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
    // Requests that a service worker answers cannot be held or changed by a test. The tests about opening offline allow it.
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    // CI tests what ships: a production build. Locally the dev server is faster to start.
    command: process.env.CI ? "pnpm build && pnpm start" : "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
