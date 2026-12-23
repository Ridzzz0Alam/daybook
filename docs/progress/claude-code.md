# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-23 (UTC)
- **Task:** 003-T6, list view and task detail, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t6-list-view (pushed)
- **Why paused:** end of a step; work goes on

### Done so far
- The human approved the plan on 2026-12-23: server, client store, list screen, task detail, proof, in that order.
- Server: counts and subtask progress in `src/modules/tasks/service/task-pages.ts`, actions in `src/app/app/tasks/actions.ts`, `GET` routes in `src/app/api/web/`, all with tests.
- Client store, list screen and task detail in `src/app/app/tasks/`, with unit tests and e2e (`e2e/tasks.spec.ts`, `task-detail.spec.ts`, `long-list.spec.ts`). All e2e pass against a production build.

### In progress
- Nothing uncommitted.

### Next step
1. Self-check of the whole diff against `main`, then the full checks.
2. Docs: DEVLOG, ARCHITECTURE.md if it changed, STATUS handoff. Reset this file.
3. Gemini Neon reviews, and the human reads the diff (rule 4: new `userId`-scoped queries), before the merge.

### Open questions / blockers
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
