# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-18 21:10 (UTC)
- **Task:** 001-T4, Drizzle + Neon + first migration, from docs/specs/001-project-setup/tasks.md
- **Branch:** feat/001-t4-drizzle (pushed: yes)
- **Why paused:** human opening a new session; T4 is finished and waits only for the human's OK on the diff

### Done so far
- All T4 work, Gemini Neon's second review applied, migration applied to Neon `dev` (a second run was a no-op),
  `lint`, `typecheck` and `test` (18 tests, integration included) pass. STATUS handoff written, T4 ticked.
  Details: the newest STATUS.md entry on this branch.

### In progress
- Nothing uncommitted.

### Next step
1. Ask the human to read the diff and say it may merge (review rule 4, schema change):
   `git diff origin/main...origin/feat/001-t4-drizzle -- . ':!pnpm-lock.yaml'`
2. On their OK, merge (review rule 6). In the same merge, reset this file to the idle state:
   `git fetch origin && git switch main && git pull --ff-only`
   `git merge --no-ff origin/feat/001-t4-drizzle -m "merge: feat/001-t4-drizzle (001-T4)"`
   run `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`; reset this file to idle and
   commit; `git push origin main && git push origin --delete feat/001-t4-drizzle`.
3. Then T5 (DeepSeek, health route) and T6 (Claude Code, CI) can start.

### Open questions / blockers
- Waiting on the human's OK on the diff.

### Commands to get back to a working state
- `git switch feat/001-t4-drizzle && corepack pnpm install`
- `corepack pnpm test` (needs `.env.local` with `DATABASE_URL` and `TEST_DATABASE_URL`; it exists now)
- `pnpm` is not on PATH here: use `corepack pnpm`, and run lint, typecheck and test separately.
