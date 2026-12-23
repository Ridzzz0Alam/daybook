# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-23 21:41 (UTC)
- **Task:** 003-T11b, fewer and faster browser tests, from `docs/specs/003-core-tasks/tasks.md`
- **Branch:** `chore/003-t11b-e2e-trim` (work commit `9a517eb`, pushed; this checkpoint is the commit after it)
- **Why paused:** the human stopped for the day while the timing run was in CI

### Done so far
- T11, the split of CI into three e2e jobs, and T11a are merged. `main` is at `3ab9413`: CI passed and production answers 200. `dev` has migration 0004.
- `playwright.config.ts`: CI prints every browser test with its time (`list` reporter).
- CI run `51442098334` on `9a517eb` measures the times now, with one worker for each job and no other run using the `test` database.
- All 134 browser tests were read and compared with the unit and integration tests. No test is changed yet.

### In progress
- The list for the human. It is a draft from reading only; the times may change it.
  - **Keep at both sizes:** `board` "shows a list as a board"; `lists` keyboard test (small screens have a drawer) and long name; `reorder` by mouse; `search`
    main test; `tags` main test and long tags; `task-detail` "edits title…" and "closes with Escape…"; `tasks` "adds tasks…" and long title;
    `trash` "deletes a task with the keyboard…".
  - **Run at one size:** `tasks` completes and reopens, moves to another list; `task-detail` subtasks; `reorder` keyboard, menu, subtasks; `board`
    columns, keyboard (1280px, because `board-drag` has a 320px one), menu and detail; `trash` for good and empty (360px, it checks the width), open list
    (360px, drawer); `long-list` 5,000 tasks (1280px).
  - **Drop, after checking what covers each:** `home` "home page renders" (`sign-in` "shows the sign-in card"); `settings` one of the two "session ended"
    tests (`session.integration.test.ts` has the deleted session); `sign-in` "unknown callback error" (`sign-in-error.test.ts`, not opened yet).
- `docs/specs/003-core-tasks/plan.md`, Testing, says "at 360px and desktop width": change it with the tests.

### Next step
1. Read the times: `gh run view 51442098334 --log | sed 's/\x1b\[[0-9;]*[A-Za-z]//g' | grep -E '[✓✘] +[0-9]+ '`. If the run was cancelled, run it again.
2. Give the human the full list: each test, its time, what happens to it, and which test still covers it. **Remove nothing before the approval.**
3. Make the changes. Then measure `workers: 2` in CI as its own commit. The tests mostly wait for the far database, so it may save more than the trim.
   Keep it only if no test gets flaky.
4. Three CI runs in a row without retries, a handoff in `STATUS.md` with the times before and after, Gemini Neon's review, the merge. Then T12.

### Open questions / blockers
- None. For the human, when there is time: on production, search "eggs" for a task "milk/eggs", and drag a card on a real phone.

### Commands to get back to a working state
- `git switch chore/003-t11b-e2e-trim && corepack pnpm install`
- Do not push while a run that should finish is going on this branch: a push cancels it, unless the commit message has `[skip ci]`.

### Commands on this machine
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
