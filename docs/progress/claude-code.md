# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-23 (UTC)
- **Task:** 003-T8, Trash, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t8-trash (from `main` at `53a4852`, pushed)
- **Why paused:** the human continues in a new session. T8 has no code yet: only reading was done.

### Done so far
- T7 (`c884957`) and the split of the e2e job in CI (`53a4852`) are merged into `main` and pushed. Lint, typecheck, 284 unit and 187
  integration tests passed on the merged result. Their remote branches are deleted.
- Read for T8: spec.md "Trash", plan.md "Trash", ui.md sections 6 and 7, ADR 0012, the `lists` and `tasks` modules and the shell.

### In progress
- Nothing uncommitted, no server left running.

### Next step
1. Check that CI on `main` passed for `53a4852` (`gh run list --branch main`), with two e2e jobs, and that
   https://daybook-nu-amber.vercel.app/api/health answers 200. Neither was known when this was written.
2. T8 touches `trash`, `tasks` and `lists`, so CLAUDE.md asks for plan mode: show the human a plan and get the open questions below
   answered before editing. The draft:
   - **Service.** `src/modules/trash/` has `domain/` and `service/`, no tables. It opens the transaction and calls new functions in
     `service/in-transaction.ts` of `tasks` (to be created) and `lists` (exists), `tx` first and `userId` second (ADR 0012).
     Functions: delete task, delete list, restore, delete for good, empty trash, page of the trash. No migration: `deleted_at`,
     `deletion_id` and the indexes `tasks_trash_idx`, `lists_trash_idx` and `tasks_deletion_idx` exist since T2.
   - **Tests first**, as a table of cases for the restore rules, then the forced failure halfway, then `describeIsolation`.
   - **Screens.** "Delete" in the task, subtask and list menus and in the task detail; the Undo message; `/app/trash` with its
     sidebar link, `GET /api/web/trash` for further pages, and the two confirmations (`shell/dialog.tsx`).
   - **e2e** for undo, restore, delete for good and empty, at both sizes, and a failed delete that comes back.
3. Then implement in that order, a commit and a checkpoint after each part.

### Found while reading, easy to miss
- `lockLists` and `lockLiveLists` see only lists outside the trash. Restoring or deleting a list for good needs a lock that also finds a
  deleted one. All lists a transaction needs are locked in one call, in id order; the Inbox is one of them when tasks move there.
- `deleteFolder` takes the advisory lock `lockListOrder` and changes lists in the trash too (`emptyFolder`). If a list operation
  needs that lock as well as list rows, take it first, everywhere. `completeTask` takes no list lock: it updates the task, then its subtasks.
- `tasks_list_fk`, `tasks_parent_fk` and `tasks_column_fk` do not cascade. Deleting **one task** for good also has to set `parent_id`
  to null on a subtask that was deleted separately before it, not only deleting a list for good.
- A task that becomes part of another order (Inbox, or a subtask that becomes an ordinary task) needs a new `position` there:
  `findTaskPosition` for one, `generateNKeysBetween` for many. It also gets `column_id` null, and its own subtasks follow it
  (`updateSubtasksList` includes those in the trash).
- Set `deleted_at` from one JavaScript `Date` for the whole group. `now()` has microseconds, which a cursor in JSON loses.
- The trash page is one order over two tables: read a page from each index with the same cursor (`deleted_at` down, `id` up), merge, cut.
- Trying again after a lost answer must not say `not_found`: an item whose `deletion_id` is its own id is already deleted.
- In the browser, the undo has to go through `TaskStore.save`, after the delete it undoes: the store sends changes one at a time.
  `removeTask` in `task-state.ts` takes a task out with its subtasks and keeps the counts right. Putting it back is new.
- Lists are not in the `TaskStore`: they change through `useChanges` in `shell/`, which refreshes the page. Deleting the open list goes
  to `/app` first. Restoring a list or task on the trash page has to refresh the counts in the sidebar.
- The Undo message must be outside `<main>` and the drawer, which can be `inert`, like the status region at the end of `app-shell.tsx`.
- Existing e2e that name the items of a menu will need "Delete": `e2e/reorder.spec.ts`, "completed tasks have no handle".

### Open questions / blockers
- For the human, with the plan. (1) A task restored to the Inbox because its list is deleted: at the top? Proposed: yes, as for tasks
  moved from another list. (2) A subtask that becomes an ordinary task: at the top of its list? Proposed: yes.
- T8 adds new `userId`-scoped queries that delete data, so the human reads the diff before the merge (rule 4), as for T4 and T6.
- Not known: whether Gemini Neon reviewed T6 up to `768739b`. Only the review of the two commits after it was passed on. The human was
  told twice and has not answered.
- Still for the human: try T6 and T7 on production, T7 on a real phone (touch was tested in emulated Chromium only).
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands on this machine
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
