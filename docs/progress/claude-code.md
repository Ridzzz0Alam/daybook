# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-19 (UTC)
- **Task:** 002-T1, production migrations in the Vercel build, from docs/specs/002-auth/tasks.md
- **Branch:** feat/002-t1-production-migrations
- **Why paused:** end of step
- **Done:**
  - Neon `main` checked read-only (SQL editor, branch `main`, database `daybook`, the only database):
    `SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema NOT IN
    ('pg_catalog','information_schema')` returned no rows. So no `app_meta` and no
    `drizzle.__drizzle_migrations`: the first production build applies `0000` onto an empty database.
- **Next step:** check Vercel docs (buildCommand override with the Next.js preset, `VERCEL_ENV`), then write
  `scripts/vercel-build.ts` with `shouldMigrate` and its unit tests.
- **Open questions:** none.
