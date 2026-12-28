import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Temporal stays behind src/lib/dates (ADR 0013).
const temporal = { group: ["temporal-polyfill", "temporal-polyfill/*"], message: "Use the functions in src/lib/dates instead." };
// A second opinion for tests only (ADR 0014).
const ruleLibrary = { group: ["rrule-temporal", "rrule-temporal/*"], message: "Use src/modules/recurrence instead." };

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { rules: { "no-restricted-imports": ["error", { patterns: [temporal, ruleLibrary] }] } },
  { files: ["src/lib/dates/**"], rules: { "no-restricted-imports": ["error", { patterns: [ruleLibrary] }] } },
  { files: ["src/modules/recurrence/**/*.test.ts"], rules: { "no-restricted-imports": ["error", { patterns: [temporal] }] } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated test reports and coverage:
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    // Written by the build:
    "public/sw.js",
    // Local editor-extension files, not part of the project:
    ".github/modernize/**",
  ]),
]);

export default eslintConfig;
