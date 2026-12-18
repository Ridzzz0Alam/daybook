import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { loadEnvLocal } from "./src/lib/load-env-file";

// Test workers inherit process.env from here, so integration tests see TEST_DATABASE_URL.
loadEnvLocal();

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    exclude: ["node_modules", ".next", "e2e/**"],
    globalSetup: ["./src/test/global-setup.ts"],
  },
});
