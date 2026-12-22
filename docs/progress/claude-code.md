# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 003-T3, lists and folders service, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t3-lists-service (pushed)
- **Why paused:** waiting for Gemini Neon's review and for the human to read the diff

### Done so far
- All of T3 and a self-check. What was done and tested is in the newest STATUS handoff.

### In progress
- Nothing uncommitted of ours. `docs/specs/003-core-tasks/ui.md` is untracked in the shared working folder: it is Gemini
  Neon's T0 work. Do not delete it or commit it on this branch; T0 gets its own branch.

### Next step
1. Apply Gemini Neon's findings.
2. When the human says the diff may merge: check CI on the branch head, tick T3, set STATUS active tasks to T4 and T0, reset
   this file to idle, and merge (WORKFLOW rule 6).
3. Start T4 on `feat/003-t4-tasks-service`. T5 also needs T0 part A merged: ask the human if `ui.md` is ready for review.

### Open questions / blockers
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `git fetch origin && git switch feat/003-t3-lists-service && git pull --ff-only && corepack pnpm install`
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
