# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-24 10:09 (UTC)
- **Task:** 003-T11b, fewer and faster browser tests, from `docs/specs/003-core-tasks/tasks.md`
- **Branch:** `chore/003-t11b-e2e-trim` (pushed)
- **Why paused:** not paused; two workers are measured in CI

### Done so far
- `playwright.config.ts`: CI prints every browser test with its time (`list` reporter).
- **Before:** CI run `51442098334` on `9a517eb`, one worker, passed without retries: 134 tests, 24.2 minutes of test time. The jobs took 11.2, 7.0
  and 12.0 minutes (1/3, 2/3, 3/3), with setup and build.
- **Trim, one worker:** CI run `51559977181` on `e2669aa`, passed without retries: 119 tests, 18.1 minutes of test time; jobs 6.9, 9.0, 5.6 minutes.
- The trim is done as in the list: 119 tests. The test names before and after were compared: only the approved runs are gone.

### The list, approved by the human on 2026-12-24 and done: 15 test runs fewer, about 4.4 minutes (18%) of test time
- **Run at 1280px only** (the 360px run goes): `long-list` 5,000 tasks (66 s); `board` columns (24.7), keyboard (11.6), menu and detail (15.7);
  `reorder` keyboard (11.6); `tasks` completes and reopens (16.7).
- **Run at 360px only** (the 1280px run goes): `reorder` menu (9.9), subtasks (11.9); `task-detail` subtasks (21.1); `tasks` moves to another list
  (17.8); `trash` for good and empty (25.5), open list (30.4).
- **Drop:** `home` "home page renders" (0.2; `sign-in` "shows the sign-in card"); `sign-in` "unknown callback error" (0.1; `sign-in-error.test.ts`, and
  "access_denied" shows the message on the page); `settings` "session ended (cookie gone)" (3.2; "session deleted" stays, `actions.test.ts`,
  `session.integration.test.ts`, and the same case in `lists` and `tasks`).
- **Everything else stays**, the main path, layout and mouse drag of each feature at both sizes.
- `docs/specs/003-core-tasks/plan.md`, Testing, says "at 360px and desktop width": change it with the tests.

### Next step
1. Read the times of the CI run with two workers, and look for retries.
2. Decide on `workers: 2`. The tests mostly wait for the far database, so it may save more than the trim.
   Keep it only if no test gets flaky.
3. Three CI runs in a row without retries, a handoff in `STATUS.md` with the times before and after, Gemini Neon's review, the merge. Then T12.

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
