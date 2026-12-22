# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 003-T2, tables for lists, tasks and tags, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t2-tables (pushed)
- **Why paused:** waiting for Gemini Neon's review and for the human to read the diff

### Done so far
- All of T2 and a self-check. What was done and tested is in the newest STATUS handoff.
- T1 is merged and healthy on production.

### In progress
- Nothing uncommitted of ours. `docs/specs/003-core-tasks/ui.md` is untracked in the shared working folder: it is Gemini
  Neon's T0 work in progress. Do not delete it or commit it on this branch; T0 gets its own branch.

### Next step
1. Apply Gemini Neon's findings. Migrations 0002 and 0003 are already applied to Neon `test`, so do not edit them: a schema
   fix is a new migration.
2. When the human says the diff may merge: check CI on the branch head, tick T2, set STATUS active tasks to T3 and T0, reset
   this file to idle, and merge (WORKFLOW rule 6).
3. After the merge: check that the production deploy migrated and `/api/health` answers 200, then run
   `corepack pnpm db:migrate` for Neon `dev` (`DATABASE_URL` in `.env.local`).
4. Start T3 on `feat/003-t3-lists-service`.

### Open questions / blockers
- The human signs in on production once, to finish T1's acceptance.
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `git fetch origin && git switch feat/003-t2-tables && git pull --ff-only && corepack pnpm install`
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
