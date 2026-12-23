# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-23 (UTC)
- **Task:** 003-T10, Search, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t10-search, in the worktree `daybook-t10` (T9 and T11 run in their own)
- **Why paused:** end of step; port 3000 was used by another session

### Done so far
- The hook `use-open-task.ts`, the service `searchTasks` and the search page. Unit and search integration tests pass.
- `e2e/search.spec.ts` is written, not run yet.

### Next step
1. When port 3000 is free: build, start, run all e2e tests, stop the server. Run all integration tests.
2. Handoff in STATUS, DEVLOG, this file back to idle, push, report CI. Do not merge.

### Open questions / blockers
- none

### Commands on this machine
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
