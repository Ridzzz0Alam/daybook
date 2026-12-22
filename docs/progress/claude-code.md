# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 003-T5, app shell and lists, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t5-app-shell (pushed)
- **Why paused:** waiting for Gemini Neon's review

### Done so far
- All of T5 and a self-check. What was done and tested is in the newest STATUS handoff.
- T4 is on `feat/003-t4-tasks-service`, with its own checkpoint. Gemini Neon approved it with one nit (a cursor date that accepts
  `null`). The human has not yet said that its diff may merge (rule 4).

### In progress
- Nothing uncommitted.

### Next step
1. Merge T4 first if the human has approved it. T4 and T5 both add entries at the top of STATUS and DEVLOG and change this file:
   keep both entries.
2. Apply Gemini Neon's findings on T5, check CI on the branch head, tick T5, set STATUS active tasks to T6, reset this file to
   idle, and merge (WORKFLOW rule 6).
3. Start T6 on `feat/003-t6-list-view`. It needs T4 and T5 merged.

### Open questions / blockers
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then
  `corepack pnpm exec playwright test`: it uses the running server.
