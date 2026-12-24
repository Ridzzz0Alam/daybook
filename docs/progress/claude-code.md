# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-24 11:03 (UTC)
- **Task:** 003-T11b, fewer and faster browser tests, from `docs/specs/003-core-tasks/tasks.md`
- **Branch:** `chore/003-t11b-e2e-trim` (pushed)
- **Why paused:** the new count stopped at run 1 with another flaky test; the human decides about the time limits

### Done so far
- `playwright.config.ts`: CI prints every browser test with its time (`list` reporter).
- **Before:** CI run `51442098334` on `9a517eb`, one worker, passed without retries: 134 tests, 24.2 minutes of test time. The jobs took 11.2, 7.0
  and 12.0 minutes (1/3, 2/3, 3/3), with setup and build.
- **Trim, one worker:** CI run `51559977181` on `e2669aa`, passed without retries: 119 tests, 18.1 minutes of test time; jobs 6.9, 9.0, 5.6 minutes.
- **Two workers, kept so far:** CI run `51562554317` on `fb52b57`, passed without retries (clean run 1 of 3): jobs 5.1, 5.3, 3.6 minutes. The tests
  themselves take a little longer (20.7 minutes together), because two share a machine.
- **Clean run 2 was not clean:** CI run `51564215515` passed, but `task-detail` "edits title, priority and notes" (360px) needed a retry. It waits 5 s for
  "Saved.", behind up to five saves that go one at a time. With two workers the median test takes 10.1 to 11.4 s instead of 8.6. No sign of a bug in the app.
- **The new count stopped at run 1:** CI run `51569450630` on `7e4d452`: `lists` "puts lists in folders…" passed the default limit of 30 s for a whole test.
  With two workers five more tests came within 2 s of it or just over: `board` columns, `lists` "adds, opens…" and the keyboard test at both sizes, and `search` with many
  results (which has 90 s). `search`, `tags` and `trash` already have 90 s for a test and 20 s for a check; `lists`, `board`, `tasks`, `reorder`, `task-detail` do not.
- Gemini Neon reviewed the branch at `4440453`: no findings. The human approved the merge once two more runs pass without retries.
- **003-T12** is on `feat/003-t12-speed-proof` (worktree `daybook-t12`, not pushed). Measured with 10,000 tasks: every query under 15 ms. The count of a tag
  read the whole table: fixed, with a test. **Open:** the sidebar's counts (`countOpenByList`) read the whole table when it has many changes since the last
  vacuum (2.8 ms), otherwise the index (1.0). Counting for each list by its id always uses the index (1.7 and 1.0), but then the lists must be loaded first. Then
  `speed.md` and the frame times. The seeded users are deleted again.
- **Phase 3 code:** T1 is on `feat/004-t1-dates` (read by me, no findings; for Gemini Neon and the human); an agent writes T7 on `feat/004-t7-rule-engine`.
- **Phase 3:** spec approved; plan, ADRs 0013 to 0015 and tasks too, by the human and Gemini Neon, on `docs/004-time-spec` (worktree `daybook-004`, not pushed or merged).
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
1. Three CI runs in a row without retries. The human approved the longer wait, two workers, and the merge after that (2026-12-24).
2. Handoff in `STATUS.md` with the times, tick T11b, merge into `main`. Then T12 takes `main` in.

### Open questions / blockers
- For the human: the same limits (90 s and 20 s) for all browser tests in CI, and two workers? Or one worker?
- For the human: may the sidebar's counts read the whole table when Postgres prefers it?
- For the human, when there is time: on production, search "eggs" for a task "milk/eggs", and drag a card on a real phone.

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
