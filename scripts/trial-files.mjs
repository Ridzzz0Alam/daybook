import { readdirSync, statSync, writeFileSync } from "node:fs";
const root = ".next/static";
const files = readdirSync(root, { recursive: true }).map(String).filter((f) => statSync(`${root}/${f}`).isFile() && /\.(js|css|woff2)$/.test(f));
writeFileSync("public/trial-files.json", JSON.stringify(files.map((f) => "/_next/static/" + f.replaceAll("\\", "/"))));
console.log(files.length, "files,", Math.round(files.reduce((sum, f) => sum + statSync(`${root}/${f}`).size, 0) / 1024), "kB");
