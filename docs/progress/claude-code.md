# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 003-T6, list view and task detail, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t6-list-view (from `main` at `ec5f76e`, pushed; holds only this checkpoint)
- **Why paused:** the human stopped for the day. The plan below was shown but **not approved yet**

### Done so far
- T4 (`707f3e2`) and T5 (`ec5f76e`) are merged and live: CI and the Vercel deploys passed, `/api/health` on production answers 200.
- T6: only the reading and the plan. No code.

### In progress
- Nothing uncommitted, no stash, no server left running.

### Next step
1. Ask the human to approve this plan. Do not edit code before that.
   1. **Server:** counts (open tasks per list, completed tasks of a list, subtask progress), server actions, and `GET /api/web/` routes
      for further pages and task details. Every query is scoped by `userId`, with `describeIsolation` cases.
   2. **Client store:** plain TypeScript on React's `useSyncExternalStore`, no state library. Merges pages, applies changes at once, and
      undoes only the change that failed. Unit tests before any screen uses it.
   3. **List screen:** quick add, complete and reopen, "Completed", "Move to list…", the "…" menu in a list page's header, the second
      line of the empty state. `@tanstack/react-virtual` (in plan.md) for at most 200 task rows; check its docs first.
   4. **Task detail:** `?task=<id>`; title, priority, list, notes that save by themselves, subtasks. Beside the list from 1024px, over it below.
   5. **Proof:** e2e for every action, an invalid value, a failed save, and 5,000 tasks, at 360px and 1280px.
2. Then build it in that order, with a checkpoint after each step. The screens are in `ui.md`, sections 4 and 5. No migration.
3. Before the merge: Gemini Neon's review, and the human reads the diff (rule 4: new `userId`-scoped queries). After it, the human uses it on
   production (T6's acceptance).

### Open questions / blockers
- The plan's approval (step 1).
- Left from T5's review: on small screens a screen reader may miss "List added.". Look at it if T6 adds a status region for the shell.
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
