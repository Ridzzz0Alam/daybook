import { defineConfig } from "drizzle-kit";
import { parseEnv } from "./src/lib/env";
import { loadEnvLocal } from "./src/lib/load-env-file";

loadEnvLocal();

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: parseEnv(process.env).DATABASE_URL },
  strict: true,
  verbose: true,
});
