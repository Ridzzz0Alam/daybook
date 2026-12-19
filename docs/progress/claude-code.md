# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-19 (UTC)
- **Task:** 002-T3, Better Auth with Google, auth and settings schema, from docs/specs/002-auth/tasks.md
- **Branch:** feat/002-t3-better-auth
- **Why paused:** end of step
- **Done:** better-auth 1.7.30 pinned (1.7.31 was under pnpm's minimum release age; the auto-added
  `minimumReleaseAgeExclude` entries were reverted, not committed). `parseAuthEnv`/`getAuthEnv` in
  `src/lib/env.ts` with tests. Schemas in `src/modules/auth/db/schema.ts` and
  `src/modules/settings/db/schema.ts`; migration `drizzle/0001_auth_and_settings.sql` (tables only), applied
  to Neon `dev` (the `.env.local` DATABASE_URL; neonctl not signed in, so the branch name was not re-checked).
- **In progress:** nothing uncommitted.
- **Next step:** `src/modules/auth/service/auth.ts` (`createAuth`, `getAuth`, `getSession`, `requireSession`),
  `src/modules/auth/client.ts`, `src/app/api/auth/[...all]/route.ts`, then the integration tests (plan in
  ~/.claude/plans, summarised in the STATUS handoff when done), then docs.
- **Open for the human:** `settings/db/schema.ts` imports the `users` table from `auth/db/schema.ts` for its
  foreign key; to be recorded in ARCHITECTURE.md as the one allowed cross-module `db/` import (schema
  references only).
