import { defineConfig } from "drizzle-kit";
import { parseEnv } from "./src/lib/env";
import { existsSync } from "node:fs";

// Tools outside Next.js (drizzle-kit) do not load .env.local themselves; variables already set win.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/lib/db/schema.ts", "./src/modules/*/db/*schema.ts"],
  out: "./drizzle",
  dbCredentials: { url: parseEnv(process.env).DATABASE_URL },
  strict: true,
  verbose: true,
});
