# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 003-T4, tasks service, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t4-tasks-service (pushed)
- **Why paused:** waiting for Gemini Neon's review and for the human to read the diff

### Done so far
- All of T4 and a self-check. What was done and tested is in the newest STATUS handoff.
- T0: Gemini Neon's `ui.md` is reviewed and fixed on `docs/003-t0-ui-design` (pushed). The human has not approved it yet.

### In progress
- Nothing uncommitted.

### Next step
1. When the human approves the UI design: tick T0 on its branch, set its status line to approved, and merge it.
2. Apply Gemini Neon's findings on T4. When the human says the diff may merge: check CI on the branch head, tick T4, set STATUS
   active tasks to T5, reset this file to idle, and merge (WORKFLOW rule 6). Both branches add an entry at the top of the
   STATUS log, so the second merge conflicts there: keep both.
3. Start T5 on `feat/003-t5-app-shell`. It needs T0 merged.

### Open questions / blockers
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `git fetch origin && git switch feat/003-t4-tasks-service && git pull --ff-only && corepack pnpm install`
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
