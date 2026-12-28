// Runs after `next build`: writes `public/sw.js`, which knows the files of this build. Run by Node's built-in type stripping, so this file
// uses only erasable TypeScript syntax and no imports from src/.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const STATIC = ".next/static";
const TEMPLATES = "scripts/service-worker";

/** The addresses of all files that a page can load. Source maps are for people. */
export function filesOf(paths: readonly string[]): string[] {
  return paths
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => !path.endsWith(".map"))
    .map((path) => `/_next/static/${path.split("/").map(encodeURIComponent).join("/")}`)
    .sort();
}

export function fillIn(template: string, buildId: string, files: readonly string[]): string {
  return template.replace('"__BUILD__"', () => JSON.stringify(buildId)).replace('["__FILES__"]', () => JSON.stringify(files));
}

/** `next build` reads these files too, and what is set already wins. */
function isDeviceCopyEnabled(): boolean {
  for (const file of [".env.production.local", ".env.local", ".env.production", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
  return process.env.DEVICE_COPY_ENABLED === "true";
}

function write(): void {
  if (!isDeviceCopyEnabled()) {
    writeFileSync("public/sw.js", readFileSync(join(TEMPLATES, "remove-worker.js"), "utf8"));
    console.log("public/sw.js: removes an earlier service worker");
    return;
  }
  const buildId = readFileSync(".next/BUILD_ID", "utf8").trim();
  const entries = readdirSync(STATIC, { recursive: true, withFileTypes: true });
  const files = filesOf(entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name).slice(join(STATIC).length + 1)));
  writeFileSync("public/sw.js", fillIn(readFileSync(join(TEMPLATES, "worker.js"), "utf8"), buildId, files));
  console.log(`public/sw.js: build ${buildId}, ${files.length} files`);
}

if (import.meta.main) write();
