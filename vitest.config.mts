import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { existsSync } from "node:fs";

// Vitest does not load .env.local itself. Test workers inherit process.env from here, so integration
// tests see TEST_DATABASE_URL. Variables already set in the environment win.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const integrationTests = "src/**/*.integration.test.ts";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    projects: [
      {
        test: {
          name: "unit",
          include: ["src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.test.ts"],
          exclude: ["node_modules", ".next", "e2e/**", integrationTests],
        },
      },
      {
        // Needs TEST_DATABASE_URL; the global setup migrates the test database once per run.
        test: {
          name: "integration",
          include: [integrationTests],
          globalSetup: ["./src/test/global-setup.ts"],
          // A test can make dozens of round trips, and CI is about 130 ms away from the database.
          testTimeout: 45_000,
        },
      },
    ],
  },
});
