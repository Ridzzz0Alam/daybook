# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-18 21:00 (UTC)
- **Task:** 001-T4, Drizzle + Neon + first migration, from docs/specs/001-project-setup/tasks.md
- **Branch:** feat/001-t4-drizzle (pushed: yes)
- **Why paused:** waiting for the human to create `.env.local` (none exists on this machine)

### Done so far
- Pinned `drizzle-orm@0.45.4`, `@neondatabase/serverless@1.2.2`, `drizzle-kit@0.31.11`; `esbuild: false` in
  `pnpm-workspace.yaml` `allowBuilds` (pnpm 11 blocks unlisted build scripts; binaries come from `@esbuild/*`).
- `src/lib/db/{schema,client,app-meta}.ts`, `src/lib/load-env-file.ts`, `drizzle.config.ts`, scripts
  `db:generate`/`db:migrate`, migration `drizzle/0000_init_app_meta.sql` (generated with a placeholder URL).
- Integration test `src/lib/db/app-meta.integration.test.ts`; `src/test/global-setup.ts` migrates the
  `test` branch first. `.env.example` has `TEST_DATABASE_URL`. ARCHITECTURE.md and DEVLOG updated.
- `pnpm lint` and `pnpm typecheck` pass. Tests not yet run (need the database).

### Next step
1. Once `.env.local` has `DATABASE_URL` (Neon `dev`) and `TEST_DATABASE_URL` (Neon `test`):
   `corepack pnpm db:migrate` (twice: the second must be a no-op), then `corepack pnpm test`.
2. If the DEVLOG "Result" line is not true, fix it. Add the STATUS handoff, tick T4, reset this file to idle.
3. Ask Gemini Neon for the second review; the human reads the diff (rule 4); then merge (rule 6).

### Open questions / blockers
- `.env.local` missing: the human creates it.

### Commands to get back to a working state
- `git switch feat/001-t4-drizzle && corepack pnpm install`
- `corepack pnpm lint && corepack pnpm typecheck`
