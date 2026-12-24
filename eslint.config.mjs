import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Temporal stays behind src/lib/dates (ADR 0013).
    ignores: ["src/lib/dates/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["temporal-polyfill", "temporal-polyfill/*"], message: "Use the functions in src/lib/dates instead." },
          ],
        },
      ],
    },
  },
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
    // Local editor-extension files, not part of the project:
    ".github/modernize/**",
  ]),
]);

export default eslintConfig;
