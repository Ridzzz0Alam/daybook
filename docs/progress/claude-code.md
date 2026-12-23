# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-23 (UTC)
- **Task:** 003-T9, Tags, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t9-tags (T10 and T11 run in their own worktrees; rules in STATUS, "003-T8, approved for merge")
- **Why paused:** end of step

### Done so far
- Service: `tags` module (create, rename, delete, list; `duplicate` for a name that differs only in case; every leading `#` is dropped).
  `tasks`: `tagIds` on every task, `addTagToTask`, `removeTagFromTask`, `getTaggedTasks` (newest first, by id). 342 unit and 276 integration tests pass.

### Next step
1. Browser store: a change that adds or removes a tag (`task-state.ts`), actions, and `GET /api/web/tags/[tagId]/tasks`.
2. Sidebar section "Tags", with the forms and the dialog from `ui.md`, section 8.
3. Page `/app/tags/[tagId]`; it needs the number of tasks of a tag for the virtual rows, which no service gives yet.
4. Tag pills on rows, and the picker in the task detail. Then e2e, docs and the handoff.
   E2e limits must allow for saves of over a second each in CI (see `e2e/trash.spec.ts`).

### Open questions / blockers
- none

### Commands on this machine
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
