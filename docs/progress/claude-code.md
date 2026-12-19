# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-19 (UTC)
- **Task:** 002-T1, production migrations in the Vercel build, from docs/specs/002-auth/tasks.md
- **Branch:** feat/002-t1-production-migrations
- **Why paused:** waiting for review
- **Done:**
  - Neon `main` checked read-only (SQL editor, branch `main`, database `daybook`, the only database):
    `SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema NOT IN
    ('pg_catalog','information_schema')` returned no rows. So no `app_meta` and no
    `drizzle.__drizzle_migrations`: the first production build applies `0000` onto an empty database.
  - Vercel docs checked (Context7): `vercel.json` `buildCommand` overrides the Next.js preset's build command;
    `VERCEL_ENV` is available at build time; "Enable access to System Environment Variables" is checked on the
    project (dashboard). devDependencies (drizzle-kit) are installed during Vercel builds by default.
  - `scripts/vercel-build.mts` (`.mts` so Node runs it as ESM without the MODULE_TYPELESS warning; the test
    imports `./vercel-build.mjs`), unit tests in `scripts/vercel-build.test.ts` (unit glob widened in
    `vitest.config.mts`), `vercel-build` script, `vercel.json`, ARCHITECTURE.md and README updated.
    Lint, typecheck and all 58 tests pass. Locally the runner stops with `spawnSync pnpm ENOENT` because pnpm
    is not on PATH here (corepack only); Vercel has pnpm.
  - Preview build log checked: no migration (quoted in the STATUS entry). Self-check note in STATUS.md.
- **Next step:** apply Gemini Neon's second review; the human reads the diff; merge; quote the production build
  log (`drizzle-kit migrate` before `next build`); tick T1; reset this file.
- **Open questions:** none.
