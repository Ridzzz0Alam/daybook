// Vercel's build command (vercel.json). Production builds apply pending migrations before building, so a
// deploy whose code needs a new column never goes live without it; every other build only builds (ADR 0005).
// Run by Node's built-in type stripping, so this file uses only erasable TypeScript syntax and no imports
// from src/.
import { spawnSync } from "node:child_process";

type Env = Readonly<Record<string, string | undefined>>;

export function shouldMigrate(env: Env): boolean {
  return env.VERCEL_ENV === "production";
}

export function buildSteps(env: Env): readonly string[] {
  return shouldMigrate(env) ? ["db:migrate", "build"] : ["build"];
}

function runScript(script: string): void {
  console.log(`> pnpm ${script}`);
  const result = spawnSync("pnpm", [script], { stdio: "inherit" });
  if (result.error) console.error(result.error);
  if (result.signal) console.error(`pnpm ${script} terminated by signal ${result.signal}`);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (import.meta.main) {
  console.log(
    `VERCEL_ENV=${process.env.VERCEL_ENV ?? "(unset)"}: ${shouldMigrate(process.env) ? "migrating, then building" : "building only, no migration"}`,
  );
  for (const script of buildSteps(process.env)) runScript(script);
}
