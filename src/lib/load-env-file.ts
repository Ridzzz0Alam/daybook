import { existsSync } from "node:fs";

/**
 * Loads `.env.local` into `process.env` for tools that run outside Next.js (drizzle-kit, Vitest).
 * Next.js loads it itself for the app. Variables already set in the environment win.
 */
export function loadEnvLocal(path = ".env.local"): void {
  if (existsSync(path)) {
    process.loadEnvFile(path);
  }
}
