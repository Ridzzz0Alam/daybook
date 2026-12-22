# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 003-T5, app shell and lists, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t5-app-shell (pushed)
- **Why paused:** waiting for Gemini Neon to review two commits, `01322c1` and `7738c92`

### Done so far
- T4 is merged and live. Both nits of the T5 review are applied. Adding a list now opens it (the human decided). Details: newest
  STATUS handoff.

### In progress
- Nothing uncommitted, no server left running.

### Next step
1. When Gemini Neon has reviewed `01322c1` and `7738c92`: apply what it finds, and check CI on the branch head.
2. Tick T5, add a STATUS entry, set this file to idle, and merge (rule 6: all checks on the merged result, then push, then CI, the
   Vercel deploy and `/api/health` on production). T5 needs no rule 4 approval.
3. Then T6 on `feat/003-t6-list-view`. It also covers what T5 left out: the "…" menu in a list page's header, the counts, and the
   second line of the empty state.

### Open questions / blockers
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
