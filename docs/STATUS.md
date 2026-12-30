# Status

Every agent reads this first and adds a handoff entry at the end of every session. Newest entry on top.

## Current state

- **Phase:** between 4 and the next one. **Phase 5, Reminders, is postponed** by the human (2026-12-30): the website first, then phones. Phase 4, Offline and sync, was closed by the human on 2026-12-30 with the checks below open. Phase 3, Time, is closed with one of them open. Phase 2 is closed.
- **Active spec:** `docs/specs/007-productivity/` (phase 6). The human approved the spec, the plan with its four small choices, the tasks, the five new tables and ADR 0020 on 2026-12-30. On hold: `docs/specs/006-reminders/`. Its spec is approved; its plan, tasks and ADRs 0018 and 0019 are drafts that nobody has approved.
- **Active task:** none; paused by the human on 2026-12-30. Next session: 007-T1 (Claude Code, high-risk) and 007-T0 (Gemini Neon, `ui.md`). For T1: `addToHabit` handles -1 and stops at 0.
- **Unmerged branches and their base** (at most two high-risk tasks): none.
- **Checks still open. Nobody has done them yet**, and nothing here says that they pass. By the human, with `docs/specs/005-offline-sync/try-out.md`:
  1. Installing Daybook on Android, iOS, Windows and macOS (criterion of spec 005).
  2. Narrator with the status of sync (criterion of spec 005: the part about the screen reader).
  3. Narrator with the calendar (criterion of spec 004).
  4. Phone and laptop, both changed offline, then online again. Tests in browsers cover this, real devices do not.
- **Exception to "one task at a time"**, decided by the human on 2026-12-24: tasks may run in parallel until 2026-12-27 00:00. After that, one at
  a time again.
- **Progress files:** `docs/progress/` (one per agent; read yours before starting).
- **Accounts:** GitHub, Neon, Vercel, Better Stack set up for this repo; Sentry kept as fallback. Google Cloud
  project `daybook` (`daybook-518210`) for the OAuth client, billing disabled. Cloudflare and Resend needed in later phases.
- **Cloud resources:** GitHub `Ridzzz0Alam/daybook` (public, `main` blocks force-push and deletion; no PRs); Neon project `daybook`
  (`autumn-block-89987902`, aws-eu-central-1, branches `main`/`dev`/`test`); Vercel project `daybook`
  (functions in `fra1`); Better Stack error app `daybook` and log source `daybook` (US data region, free plan); Better Stack uptime monitor on production `/api/health/live`
  (every 3 minutes, e-mail alerts); GitHub asks `/api/health` every 6 hours (`database-check.yml`).
- **Team:** Claude Code (tech lead, writes all code, first reviewer), Gemini Neon
  (UI/UX designer and second reviewer; writes no code). See `docs/WORKFLOW.md`.
- **Blocked on:** nothing
- **Production URL:** https://daybook-nu-amber.vercel.app

## Handoff log

<!-- Template: copy for each session

### YYYY-MM-DD, <agent/model>, task <ID>
- Done:
- Tests added:
- Not done / next step:
- Decisions made (link DEVLOG or ADR):
- Problems noticed outside this task:
- Commands to verify: pnpm check
-->

### 2026-12-30, Claude Opus 5.6, the security alert for minimatch
- Asked for by the human. `minimatch` 11.0.13 (alert 2 on GitHub, moderate) came only through ESLint and its plugins, so the live app was not affected. An override in `pnpm-workspace.yaml` puts 11.0.25
  there, the first version with the fix. Not the newest one, which was a day old.
- Checks: lint (and that it still finds an error), types, 2,600 unit tests, CI. The override can go when ESLint and its plugins ask for 11.0.25 or later.

### 2026-12-30, Claude Opus 5.6, task 005-T6
- Done: all speed targets are met (`specs/005-offline-sync/speed.md`); the agenda needed a fix, from 170 to 68 ms. 200 new simulator seeds passed. A page now really asks for changes within a minute; it could be 90 s.
- Review of the whole phase (DeepSeek, server and browser apart): eight findings, four fixed, each with a test or a new measurement. The worst: offline, somebody who had just signed in saw the tasks of the user before them, until their own first download was done.
  Second look: the same was still possible right after signing in, fixed. Kept: after 5 s, a page makes way for another user also while a change is being written.
- Not fixed: a merge rule for subtasks and going back to a backup, both in ARCHITECTURE 5; and one wrong finding (tests that exist).
- The human approved the merge on 2026-12-30, and closed spec 005 and phase 4 on the same day without the checks by hand: they are listed as open above. The rule for subtasks stays as it is (ARCHITECTURE 5).
- `DEVICE_COPY_ENABLED` was deleted in Vercel on 2026-12-30, after the human had loaded Daybook again on all devices. They do not want a warning for the instant before a page closes.

### 2026-12-30, Claude Opus 5.6, task 005-T4c, step 2
- Done: the switch and the old server actions are gone. Changes made before the copy is there wait, or say that they were not saved; without storage Daybook is read-only (`ui.md` 8).
- Second review (DeepSeek): changes requested, six findings, five fixed; the worst: a waiting change was lost without a word when another tab signed out or someone else signed in. Second
  look: four more, three fixed. The browser tests found one more, fixed. Kept: with a full disk and a complete copy only each change says that it failed; a question about later dates counts as a change that waits.
- Noticed, not changed, both also on the live site: a change made in the instant before the page closes, before it is on the disk, is lost; what a closed tab did not send, another tab sends up to a minute later.
- The human approved the merge on 2026-12-30. After it: load Daybook again on every device, then ask the human before deleting `DEVICE_COPY_ENABLED` in Vercel. Going back: ARCHITECTURE 5.

### 2026-12-28, Claude Opus 5.6, the security alert for esbuild
- Asked for by the human. `esbuild` 0.18.20 (GHSA-67mh-4wv8-2f99) came only through an unmaintained package that `drizzle-kit` asks for. An override in `pnpm-workspace.yaml`
  puts 0.25.12 there, which was installed already. The live app was not affected: the hole is in esbuild's development server, which Daybook does not use.
- Checks: all 8 migrations on a new local database, `drizzle-kit generate` finds no change, lint, types, 2,698 unit and 625 integration tests.
- The override can go when `pnpm why esbuild` shows no `@esbuild-kit` any more.

### 2026-12-28, Claude Opus 5.6, task 003-T12, spec 003 closed
- Done: frame times while dragging with 5,000 tasks, in `docs/specs/003-core-tasks/speed.md`. At most 33 ms (limit 50) at 1280, 1900 and 2560px, and 85 rows (limit 200).
- The human accepted two exceptions: the first pick-up in a new browser profile (67 to 100 ms, also with 5 tasks), and one frame of 133 ms in 1 of 24 list runs, cause not known.
- Every criterion of spec 003 was compared with its tests and is ticked. No code changed. Measured with simulated mouse movement in Playwright's Chromium.
- The human closed spec 003, and phase 2 with it, and approved the merge on 2026-12-28. Next: step 2 of 005-T4c.

### 2026-12-28, Claude Opus 5.6, task 005-T4c, step 1
- The human tried T4b, T5a and T5b on a preview with the switch on: everything works. The trial branch and its variable in Vercel are gone. Neon `dev` has migration 0007.
- The tab of the browser gets the new icon together with the switch. The old icon moved to `public/`, because Next.js always links one in `src/app/`.
- Second review: changes requested, three findings, all about the time of switching on or off, none in the code of this branch. Not changed, because step 2 removes the old way
  of saving; ARCHITECTURE says what to do instead. It confirms the last three fixes of T5b.
- The human approved the merge and `DEVICE_COPY_ENABLED=true` for Production in Vercel on 2026-12-28, and accepts the three findings as documented. How to switch it off again: ARCHITECTURE. Step 2, the removal of the old
  code, after a few days of use.

### 2026-12-28, Claude Opus 5.6, task 005-T5b
- Done, behind `DEVICE_COPY_ENABLED`: Daybook opens at every address without a connection and can be installed. A build now writes `public/sw.js`; without the switch that file
  removes an earlier service worker. No migration, no contract change, no new dependency.
- Second review: changes requested, nine findings, three fixed; second look: three more, fixed. The worst came from a browser test: during an update, the older worker deleted the files
  of the new one. Not tried: a real iPhone or iPad, and installing by hand.
- The human approved the merge on 2026-12-28. Next: they try T4b, T5a and T5b with the switch on, before T4c. Neon `dev` needs migration 0007 for that, with their yes.

### 2026-12-28, Claude Opus 5.6, task 005-T5a
- Done, behind `DEVICE_COPY_ENABLED`: the state of sync, refused changes, earlier versions of notes, what needs a connection, and signing out. No migration, no contract change, no new dependency.
  `ui.md` has the additions the human approved: when signing out stops, it names what to check. T5 is in two parts now (`tasks.md`).
- Second review: changes requested, six findings, all fixed; the worst: text typed while signing out was sending was lost. Second look: five more, three fixed. Kept: text typed in the
  moment in which the session ends is lost; a tab that the browser has frozen cannot say within 0.3 s that a refused text is still in its field.
- The browser tests found one more, fixed after the reviews: "Back online. All changes are saved." took the place of the message about a refused change.
- The human approved the merge on 2026-12-28. Next step: T5b on a new branch.

### 2026-12-26, Claude Opus 5.6, task 005-T4b
- Done: with `DEVICE_COPY_ENABLED`, all screens show the copy on the device and change it, and going from page to page takes no request. Off on the live site. No migration, no new dependency.
- Tests: the same 80 changes through the server actions and on the device, compared; new `e2e/offline.spec.ts`; CI runs all browser tests with the switch on and off (six jobs now).
- Second review: changes requested, ten findings, seven fixed. The worst: "Undo" of a removed date could lose a repeat or its moved dates. For that the contract has a new action,
  `removeDates` (0.8.2, nothing breaks). Kept: a move sends the list with the place, as the protocol says; and states that the screens do not allow.
- For T5: a session that ended is not visible yet with the switch on (changes wait on the device), nor is the state of the sync or a refused change.
- Second look: six findings, four fixed, one proved wrong by a test, one about a page that the screens cannot open.
- The human approved the merge and contract 0.8.2 on 2026-12-26. Next step: T5.

### 2026-12-26, Claude Opus 5.6, task 005-T4a
- Done: `src/app/app/sync/predict/` works out what waiting changes do to the copy, with the server's own rules. The checks of values moved from `service/` to `domain/`, so both
  use the same. No screen uses it yet. T4 is in three parts now, and the live site switches over after T5 (`tasks.md`), decided by the human.
- Tests: random changes on one device, compared with what the real server makes of them; 18 bugs planted on purpose, all found. The simulator now acts on what a device shows.
- Known limit: a completed copy cannot be changed before the server has given it its id. T4b has to say so on the screen.
- Second review: changes requested, six findings. Fixed: "Undo" was not shown if the server had given the change another clock; merged tags of a refused change; two tests
  that said more than they checked. Kept as limits, put right by the next sync: what other devices did meanwhile, and the time of a device whose clock is ahead.
- Second look: approved with two nits, both fixed. More random runs then failed in the simulator: its list of deleted tasks was wrong, not the app. It is exact now.
- For the human, not changed: "Undo" of a completed occurrence also deletes subtasks that were added to its completed copy, for good. The server has done so since 004.
- Next step: the human's yes for the merge, then T4b.

### 2026-12-26, Claude Opus 5.6, merges of the day and the health check
- The human approved contract 0.8.1 and the merge of 005-T3, and the new rules for pushing and merging (`docs/WORKFLOW.md`), which Gemini Neon reviewed.
- Done, asked for by the human: `/api/health/live` answers without the database, for the monitor that asks every 3 minutes. `/api/health` still checks the database, for
  after a deployment and for `.github/workflows/database-check.yml` every 6 hours, because Better Stack asks at least every 30 minutes. So Neon can sleep.
- Next step: 005-T4, the whole app on the copy.

### 2026-12-26, Claude Opus 5.6, task 005-T3
- Done: the copy on the device in `src/app/app/sync/`: database, waiting changes, sync, several tabs, first download. Behind `DEVICE_COPY_ENABLED`, off on the live site.
  No migration and no change on any screen. New: `idb` (IndexedDB with promises), and `fake-indexeddb` for tests.
- Tests: unit, two browsers, two tabs, a closed browser, and the simulator, whose devices now run the browser's code. Numbers and the design are in the DEVLOG.
- Second review: changes requested, seven findings. Six fixed: the worst was that after a wrong clock a later change of the user could lose against an earlier one. Kept: a single change that
  is too large is shown as "invalid", because the user can do nothing else about it. My own check found one more, about tags that became another one, fixed.
  Second look: approved with nits. Left: what happens if a tab is closed in the middle of sending is tested for that tab, not for the one that goes on.
- **For the human to approve:** contract 0.8.1, one rule made clear for all apps: after a wrong clock, first receive, then give waiting changes new clocks.
- Free limits: one visible page asks once a minute, about 14,400 calls a month at 8 hours a day, of 1,000,000 at Vercel. Neon is kept awake while a page is visible.
- **Noticed, for the human:** the uptime monitor asks `/api/health` every 3 minutes, and that asks the database, so Neon can never sleep (it does after 5 minutes). That is
  about 180 CU-hours a month at the smallest size, and the free plan has 100. Not checked in Neon's dashboard, not changed.
- Left for later: showing waiting changes on the screen (T4); deleting the copy when signing out (T5). So the switch must stay off until then.

### 2026-12-25, Claude Opus 5.6, task 005-T2
- Done: migration 0007 (four tables, `field_clocks`, triggers), `/api/sync/push` and `/api/sync/pull`, contract 0.8.0. No screen uses it yet.
- Tests: every rule, isolation, the triggers, and a simulator with three devices over a bad network. The simulator was checked by breaking the server in six ways.
- Second review (DeepSeek): 10 findings. Eight fixed in code, two by saying it in the contract. The simulator found one more, fixed. Migration 0007 locks the tables while it runs: 2 s for 10,000 tasks.
- The human approved migration 0007, the new rules of contract 0.8.0 and the merge.
- Noticed: nothing cleans up `sync_mutations` yet (jobs of phase 5). Next step: 005-T3, the copy on the device.

### 2026-12-25, Claude Opus 5.6, task 005-T0 and 005-T1
- Done: clocks and merge rules (`src/modules/sync/domain/`), contract 0.7.0 with shared cases, `ui.md`, ADR 0017 after a trial of opening offline (branch
  `chore/005-t1-offline-trial`, never to be merged). Nothing in the app uses the new code yet.
- Second review (DeepSeek): 10 findings, all fixed. Completing, the trash and the repeat rule became fields, so "the later change wins" also holds for them.
- The human approved `ui.md`, and the trial worked on their phone. Still for them: `contracts/sync-protocol.md`. Two devices that change "all later ones" of a repeat from the same date: the first to
  arrive counts, and the other is told.
- Next step: 005-T2, the server.

### 2026-12-25, Claude Opus 5.6, phase 3 closed
- The human closed phase 3 with one criterion of spec 004 open: hearing the calendar with a screen reader. It is not ticked, and is part of 005-T6.
- Next step: the human reads `docs/specs/005-offline-sync/` (spec, plan, tasks) and ADR 0003.

### 2026-12-25, Claude Opus 5.6, faster CI and the lighter process
- Done: a Postgres in each CI job, no second run of the same files on `main` (ADR 0016). About 20 minutes before, 3 to 4 now. The review rules by risk are in `docs/WORKFLOW.md`, approved by the human.
- Found by the faster tests and fixed: the sidebar kept marking the Inbox if a link was pressed before the page was ready.
- Noticed, not changed: a card added to a column with more than 50 cards goes out of view when the next cards load above it.
- Next step: the human tries the calendar with Narrator, which closes spec 004. Then the spec of phase 4, offline and sync.

### 2026-12-25, Claude Opus 5.6, task 004-T15, approved for merge
- The human read the change of `findRepeats` and said yes to the merge. CI run 51811234704 passed.
- T15 and the spec stay open for one thing: the calendar with a screen reader, by the human.
- Next step, approved by the human: faster CI (a database of its own in each job, no second run on `main`), then a lighter process for them to read.

### 2026-12-25, Claude Opus 5.6, task 004-T15, waiting for the human
- Done: the seed of 003-T12 has dates and repeats, and `speed:explain` measures the calendar. Every query takes 11 ms or less (`docs/specs/004-time/speed.md`). The seeded users are deleted again.
- **The human reads one changed query (rule 4):** `findRepeats` in `src/modules/tasks/db/repeat-queries.ts` read the whole `tasks` table. It now also asks for the ids of the user's own repeating
  tasks. The conditions on `userId` and the trash are as before, and so is the result.
- Second review (DeepSeek v4.1 Flash, trial): `findRepeats` gives the same rows as before; six findings. Fixed: no day of the seed had both all-day and timed tasks, the query for the settings was not
  measured, and the ranges were in another zone than the seeded users. Written down in `speed.md`: the small tables, the simple rules of the seed, the numbers of spec 003.
- Every criterion of the spec was compared with the tests and is ticked, except one: nobody has listened to the calendar with a screen reader. The names, headings and messages are checked by e2e tests.
- Problem noticed: with 300 repeating tasks, the browser takes about 110 ms after each change to work out six weeks. No target is missed; numbers and a way out are in `speed.md`.
- Not done: the screen reader by hand, then the spec is closed. iPhone and Safari are not tested.
- Commands to verify: `corepack pnpm check`; `pnpm speed:seed`, `pnpm speed:explain`, `pnpm speed:clean` when no CI runs

### 2026-12-25, Claude Opus 5.6, task 004-T14, approved for merge
- The human said yes to the merge. CI run 51804493667 passed: 2988 unit and integration tests, 202 e2e tests.
- Next step: T15 (speed proof, screen reader, closing the spec).

### 2026-12-25, Claude Opus 5.6, task 004-T14, ready for the human
- Done: the timeline, the sixth view of the calendar: four weeks across, a row for each task, by list in the order of the sidebar. It is in `src/app/app/calendar/timeline/`. The choice of
  tasks for every view moved from `calendar-view.tsx` to `use-shown-tasks.ts`, without a change for the other views.
- No new query, schema, contract, setting or dependency.
- Second review (DeepSeek v4.1 Flash, trial): five findings. Done: tests for the spoken dates, and for completed and later dates in one row. Not changed: a title that is longer than its bar scrolls away with it;
  "Next" stops at the last days of 2099 as in the week; the list is the heading of a bar and not repeated in its description; after deleting a task next to hidden ones, the focus goes to the heading.
- Problem noticed: `calendar-views.spec.ts` "shows a day with its hours" failed once on a busy laptop (the task stayed open after Escape) and then passed 20 of 20. Perhaps Escape came before the
  detail had the focus. Not proven.
- Tests added: `timeline.test.ts`, `barDates`, the address, `e2e/calendar-timeline.spec.ts`.
- Next step: CI, the human tries it, the merge. Then T15.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-25, Claude Opus 5.6, task 004-T13, approved for merge
- The human said yes to the merge. CI run 51792448260 passed: 2975 unit and integration tests, 196 e2e tests.
- Next step: T14 (timeline).

### 2026-12-25, Claude Opus 5.6, task 004-T13, ready for the human
- Done: tasks in the month, week, three days and day can be dragged to another day or time in steps of 15 minutes, by mouse or by holding a finger for 250 ms. "Undo" for ordinary tasks; repeating
  ones ask "Only this one" or "This and all later ones". A failed save goes back. All of it is in `src/app/app/calendar/drag/`.
- The human tried a trial page on a OnePlus 7 with Chrome, kept touch dragging and chose 250 ms (DEVLOG). That page is on `chore/004-t13-touch-trial`, which is never merged. iPhone and Safari are not tested.
- No new query, schema, contract, setting or dependency.
- Different from `ui.md`, which is updated: the hold is 250 ms, not that of lists; the copy in the hours says only the time, and a label says the rest where there are no hours.
- Second review (DeepSeek v4.1 Flash, trial): six findings. Fixed: an all-day task took more than its dates along, so a new title could go back; short tasks over midnight missed a step; the focus after a
  failed save and after "This and all later ones"; a guard for a mouse let go where the browser does not tell; tests for these.
- Tests added: `move.test.ts` (also days when the clocks change), `placeText`, `e2e/calendar-drag.spec.ts`.
- Next step: CI, the human tries it, the merge. Then T14 (timeline).
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-25, Claude Opus 5.6, task 004-T11, approved for merge
- The human read the change of `contracts/` 0.6.0 and approved the rules, "every wednesday" starting today, the extra phrases, and the merge once CI of `main` is green.
- Stays as it is, by the human's decision: "every month at 9:00", typed after 9:00, starts tomorrow and repeats on that day; "every day for 30 minutes" gives nothing.
- CI run 51779747176 of the branch passed: 2955 unit and integration tests, 187 e2e tests. The folders and guides are merged (`ebf3e70`).
- Next step: T13, which starts with a trial on the human's phone.

### 2026-12-25, Claude Opus 5.6, task 004-T11, ready for the human's review
- Done: "every …" in the title of a new task and in the date picker, saved together with the date; "Keep as text" removes both. A changed date of a repeating
  task asks "Only this one" or "This and all later ones", and shows the new repeat first if the day is not in the old one. "Delete…" offers to skip, to end the repeat, or to delete the task.
- For the human (rule 4): `contracts/` 0.6.0 (new shared cases and rules for phrases with "every"; no old case changed), and `rule` in `createTask` and `setDates`, with
  `undoDates` that removes the repeat. No new query, schema or dependency.
- To decide: "every wednesday" can start today, unlike "wednesday" alone. Beyond the table of the spec, "every week on fri", "every 3 months on the 15th", "every year on 5 march" and
  "5pm every day" are understood.
- Different from `ui.md`: a completed task in the date picker says "A completed task cannot repeat."; if the repeat ends before the new day, "New repeat" says so and has no "Save".
- First review (Claude Code): the weekday buttons did not fit at 360px; undoing a delete left the later dates out of the calendar. Fixed, with e2e checks.
- Second review (DeepSeek v4.1 Flash, trial): five findings. Fixed: repeats that go on after a comma or with a second day ("every day, except sunday") gave a wrong rule; "End before this one"
  went away when the repeat could not be loaded; "Next:" repeated the moved date. The moved date before the change stays, as T8 decided: the test was wrong. One was about the missing tests.
- Tests added: shared cases, `new-day.test.ts`, `typed-repeat.test.ts`, integration tests for `rule`, and `e2e/change-repeats.spec.ts`.
- Next step: CI, the human's review, the merge after `chore/folders-and-guides`. Then T13, which starts with a trial on the human's phone.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-25, Claude Opus 5.6, folders and guides, ready for review
- Done, as the human asked: 66 files of `src/app/app/tasks` and `src/app/app/calendar` are in folders now (`store`, `actions`, `detail`, `rows`; `agenda`, `month`, `days`,
  `shared`). In that commit only import lines changed. Eleven folders have a guide: the text in `AGENTS.md`, and a `CLAUDE.md` that points to it.
- For the human: `AGENTS.md` in the root has three new lines about the guides. `contracts/` got a guide only; no contract changed.
- Tests added: none, because nothing behaves differently. Lint, types and all unit tests pass.
- Next step: the human's review and yes to the merge, then 004-T11 on top of it.
- Commands to verify: `corepack pnpm check`, `git diff -M main...chore/folders-and-guides`

### 2026-12-25, Claude Opus 5.6, reload and Back in the calendar, approved for merge
- Done: `src/proxy.ts` gives pages under `/app` the query of their address in a header, so that Next.js never remembers an old one. `useAddressQuery` replaces
  `useSearchParams` there. An arrow key pressed while the address catches up is no longer lost.
- The human read the diff of `src/proxy.ts` and approved the merge, once CI is green.
- Proof: Back after a reload failed in 7 of 8 runs before, and in none of 8 now. The whole page load that lost changes came in 1 of 40 runs of the subtask test before, and
  in none of 200 now.
- First review (Claude Code): no findings. Second review (DeepSeek v4.1 Flash, trial): four findings. Tests added for one. Left: Back within 150 ms of an arrow key, to an older entry
  with the same view and date, moves that entry by the step. Not right: a conditional `use`, which React allows; a waiting step that is written on return to the page.
- Tests added: `e2e/calendar-address.spec.ts`, and the header in `proxy.test.ts`.
- Test fix: "saving after the session ended" in `settings.spec.ts` failed in 2 of 40 runs on `main` too. It ended the session while the page was still saving the time zone.
- Next step: a chore that the human asked for: split `src/app/app/tasks` and `src/app/app/calendar` into folders, and add guide files to about ten folders. Then T11.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-24, Claude Opus 5.6, task 004-T10, approved for merge
- Done: the human read the queries and the actions, and approved the merge. CI run 51668203695 passed: 175 e2e tests, no retries.
- Next step: `fix/calendar-back-after-reload`, then T11. The human wants T14 (the timeline).
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T10, ready for merge
- Done: the Repeat dialog with the next three dates; the repeat icon; completing, skipping and "Undo" in lists, boards, the detail and the calendar; later
  dates in every view of the calendar, with `on=` in the address. The new views of T12 have them too.
- For the human (rule 4): `findRepeats` in `modules/tasks/db/repeat-queries.ts` is new; `taskFields` in `db/queries.ts` also selects `occurrence_date` and
  `repeat_of`; `getCalendarTasks` and `getTask` answer with the rules; five new actions in `src/app/app/tasks/repeat-actions.ts`. No schema, dependency or
  contract changed.
- Different from `ui.md`: the box of a completed date stays checked until the server has answered, 600 ms at least; the weekday buttons are below "On"; the field for the
  end is called "Last day".
- First review (Claude Code): no findings in the code; took in T12.
- Second review (DeepSeek v4.1 Flash, trial): five findings. Fixed, the first two with unit tests: changing only the end of a rule moved its dates if the first day of the week in
  the settings had changed; "Next dates" had dates that were missed; stopping a repeat, or completing a date, that another tab had changed left old data. Not
  right: a second skip within a slow save (the lock waits for the answer).
- Tests added: unit tests for the store, the dialog's fields, the preview and later dates; more integration tests for the calendar and task pages; `e2e/repeats.spec.ts`.
- **Found, on `main` too:** after an action that renews the session cookie, Next.js forgets its pages. Opening a task then makes it read the page again,
  and as the address is not the one it expects, it can load the whole page again. Changes that still wait to be saved are lost. It shows about once in 20 runs of
  `task-detail.spec.ts:83`. It has the same origin as the bug with reload and Back, and is fixed in `fix/calendar-back-after-reload`.
- Known: `task-state.ts` and `calendar-view.tsx` are a little over 300 lines. Later dates of 300 repeating tasks take about 140 ms for five weeks.
- Next step: the human reads the queries and actions, CI, the merge, then the fix above.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-24, Claude Opus 5.6, task 004-T12, approved for merge
- The human approved the merge, and that the heads scroll away in a window lower than 480px. T12 ticked.
- CI passed on `d230f60` (run `51660901057`): 168 e2e tests, no retries.
- Tests added: none (docs only).
- Next step: 004-T10 (reviewed; its tests are running). Then the bug with reload and Back in the calendar, which the human approved as a task of its own
  (`fix/calendar-back-after-reload`).
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T12, ready for merge
- Done: Week and Three days in the calendar: heads, all-day tasks over several days, overlaps, the line for now, days of 23 and 25 hours with their own hours.
  On a phone three narrow columns, or for a week seven days to choose from with the hours of one. The view switcher is a select where the buttons do not fit.
- For the human (rule 4): nothing. No query, schema, dependency or contract changed.
- Different from `ui.md`: in a window lower than 480px the heads and the all-day tasks scroll away with the hours.
- First review (Claude Code): in the wide month, a click on a day other than the chosen one no longer opened its list. Fixed, with an e2e test.
- Second review (DeepSeek v4.1 Flash, trial): four findings. The same fault in the month; a day chosen on a phone while the next week was loading undid
  "Next week" (fixed, with an e2e test); a range of one day was spoken twice (fixed, with a unit test). Left: the e2e helper for the view switcher only
  knows the width of the window, which is right for all tests that there are.
- Tests added: `columns.test.ts`, more for the address and the texts, `e2e/calendar-days.spec.ts`.
- Test fixes: one test pressed Escape before the open task had the focus; the text of an empty list is looked for in `main` only.
- **Bug found, not from this task:** in the calendar, after a reload and then Back, a click on another view changes the address but not the page, until the page
  loads again. Every time in four trials, also in the month that is on `main`. The cause is not known yet: the same change of the address by a script works.
  It needs a task of its own.
- Known: in a window of 1024px with a task open beside it, the seven columns are very narrow.
- Next step: CI, the merge, then 004-T10.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-24, Claude Opus 5.6, task 004-T5, approved for merge
- Reviewed by Claude Code and DeepSeek v4.1 Flash, nothing for rule 4. T5 ticked. The human asked to go on with the merge.
- CI passed on `94b438a` (run `51652839431`). After that only `main` came in, with documents.
- Tests added: none (docs only).
- Next step: 004-T10 and 004-T12, at the same time.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T5, ready for merge
- Done: Month and Day in the calendar with the view switcher, and adding a task from all three views, also with a typed date. Days of 23 and 25 hours and days
  without a midnight are placed by the minutes that really pass (`calendar/day-hours.ts`, pure functions that T12 can use for the week).
- For the human (rule 4): nothing. No query, schema, dependency or contract changed.
- Shared code that changed: `tasks/title-field.tsx` (from quick add), `dates/month-table.tsx` (from the date picker), `shell/segmented.tsx` (from the board),
  `shell/use-media.ts`, `ListSelect`. They should behave as before; their e2e tests pass.
- Different from `ui.md`: keys in the month replace the history entry instead of making new ones, so Back does not go through every day. A new month is there at
  once, without its tasks until they are loaded. Changing to another view shows its skeleton, not the old view. An overdue task in the wide month shows no time.
- First review (Claude Code): a failed save in the list of a day was only said behind that list. Fixed, with an e2e test.
- Second review (DeepSeek v4.1 Flash instead of Gemini Neon, a trial that the human agreed to): five findings. Fixed: the list of a day stayed open on Back; a
  month that was loading showed only some of its tasks; two equal history entries within 150 ms. Not right: a lost "Selected …" message (an e2e test now covers
  it). Left: the skeleton when the view changes.
- Tests added: `day-hours.test.ts`, `month-slots.test.ts`, more for the address and the texts, `e2e/calendar-views.spec.ts`.
- Test fix: the text of an empty list is twice in the page for about 0.1 s while it loads, once hidden. This is so on `main` too. Three e2e files now look in
  `main` only.
- Found, for later: a task that becomes due while the agenda shows an earlier period is not under "Overdue" until the page is read again (T4).
- Next step: CI, the merge, then 004-T10.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-24, Claude Opus 5.6, task 004-T0, part D approved
- Done: part D of `ui.md`: week, three days, dragging, timeline (T12 to T14). Written by Claude Code, approved by the human with its 8 choices. T0 is done.
- Tests added: none (docs only).
- For T12 to T14: section D6 says which functions of T5 to use again. T13 starts with a trial of dragging by touch on a real phone.
- Next step: 004-T12.
- Commands to verify: none.

### 2026-12-24, Claude Opus 5.6, task 004-T4, approved for merge
- Gemini Neon approved it at `24fab7f`. The human read both queries (rule 4) and approved the merge. T4 ticked.
- CI passed on `b6e5e96` (run `51630990109`): 153 e2e tests, no retries. After that only `main` came in.
- Tests added: none (docs only).
- Next step: 004-T5, on top of this.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T4, ready for review
- Done: `/app/calendar` with its link in the sidebar, the frame (the range as heading, Previous, Today, Next) and the agenda: overdue tasks first, then 30 days
  of tasks from every list, "Load 30 more days" up to 366. Opening, completing, changing the date, moving and deleting go through the task store.
- **For the human (rule 4):** two new queries in `tasks/db/calendar-queries.ts`, `findTasksOnDays` and `findOverdueTasks`. Both only read, and are scoped by
  `userId`. Read and approved on 2026-12-24. No migration, nothing in `contracts/`.
- The tag page, the search and the calendar now share `tasks/use-task-page.tsx` (menu, detail, date picker, move dialog).
- Tests added: `calendar.integration.test.ts` with isolation, `e2e/calendar.spec.ts`, and unit tests for days, order, texts, the address and merging.
- Checks: lint, typecheck and unit tests pass. The 20 new integration tests pass, and so do the e2e tests of the
  calendar, the tags and the search. The whole suite runs in CI.
- Choices: the browser reads the first days itself, as in the search; loading more reads the whole longer range again; a missing `view` stays missing in the
  address, as a missing date does; if another period cannot be loaded, the old days are hidden, because the heading names the new ones.
- Not done, as planned: adding tasks, month, day and the view switcher (T5); later occurrences of repeating tasks (T10); query plans on 10,000 tasks (T15).
- Known: the agenda draws every row, so a range with thousands of tasks may be slow. T15 measures it.
- Second review (Gemini Neon, 2026-12-24): changes requested. A task from 22:00 to 00:00 was also on the next day, against section B6 of `ui.md`. Fixed in
  `daysOf`, which every view uses, with unit and integration tests. The queries did not change. The sentence in DEVLOG is corrected too.
  Second look at `24fab7f`: approved, no findings.
- Next step: CI, then the merge.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-24, Claude Opus 5.6, task 004-T0, part C approved
- Done: part C of `ui.md`, the screens for repeating tasks (T10, T11). The human asked Claude Code to write it, and approved it with its 10 choices.
- Tests added: none (docs only).
- For T10 and T11: section C11 says what the code still needs. The browser does not have the rule yet, and a date with "every …" must be saved in one transaction.
- Next step: part D before 004-T12.
- Commands to verify: none.

### 2026-12-24, Claude Opus 5.6, task 003-T12, the query plans, ready for review
- Done: `pnpm speed:seed` writes two users with 10,000 tasks each to the `test` database, `speed:explain` prints the plans, `speed:clean` deletes both users.
  The plans are in `docs/specs/003-core-tasks/speed.md`, measured again after `main` came in: every query under 13 ms (limit 50), none reads the whole table.
- **For the human (rule 4):** one changed query, `countTagged` in `tasks/db/tag-queries.ts`. It gives the same number without reading the whole `tasks` table, and
  is scoped by `userId` as before. `main` had changed it too: both changes are kept, so completed copies of repeating tasks are still left out. The human asked
  for the merge on 2026-12-24.
- The branch had loosened the spec for the sidebar's counts. That is taken back: in both measurements they use an index only (1.1 ms).
- Tests added: `page-queries.integration.test.ts` (the named queries use their index), and unit tests for the seed script, its rows and reading a plan.
- Checks: lint, typecheck, 1987 unit and 499 integration tests pass. The seeded users are deleted.
- **Not done, so T12 stays open:** the frame times while dragging in the 5,000-task list, by hand on a quiet laptop. Then the check of every criterion, and
  closing the spec.
- Second review (Gemini Neon, 2026-12-24): approve. It asked for the human's approval of the changed spec, which is why that is taken back. Two nits are left
  for later: measure a later page of a board column, and name the index of three more queries in the test.
- Next step: CI, the merge.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T6, approved for merge
- Gemini Neon approved the second half; both nits are applied. The human read `replaceTitle` (rule 4) and approved the merge. T6 ticked.
- CI passed on `467a1a8` (run `51625138368`): 145 e2e tests, no retries. `task-detail.spec.ts:142`, which needed a second try in the runs of 004-T3, passed at once.
- Tests added: none (docs only).
- Next step: the integration and e2e tests of 004-T4, then its second review.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T6 (second half, on screen), ready for review
- Done: "Add a task" in lists and on boards recognises a date while typing, quotes it with the full date, and × keeps the words as text. After saving, "Keep as text"
  puts back what was typed and removes the date. The date picker reads the same phrases. Subtasks and changed titles never get a date.
- **For the human (rule 4):** one new query, `replaceTitle` in `tasks/db/schedule-queries.ts`. It is scoped by `userId`. No migration, nothing in `contracts/`.
- How "Keep as text" is safe: `createTask` saves the usual snapshot with both titles, and `undoDates` changes the title and the date in one transaction. It answers
  `out_of_date` if the title, date, repeat or list changed since, or if the task is in the trash.
- The branch stands on 004-T3 and has `fix/task-added-before-ready` in it. A date in a task that is added before the page is ready is found too.
- Tests added: `keep-as-text.integration.test.ts`, `e2e/typed-dates.spec.ts`, and unit tests for the picker, dismissing and the store.
- Checks: CI passed on `e746517` (run `51612217515`, 138 e2e tests, no retries). Since then T3's changes and the fix came in: lint, typecheck and 1941 unit tests
  pass; e2e and integration tests run again in CI.
- Choices: dismissing "tomorrow 5pm" also covers "tomorrow"; when the last phrase is dismissed, an earlier one does not take its place; a time from a phrase goes away
  with the phrase, unless the user changed it; "Start date" takes only YYYY-MM-DD.
- Not done: a check on a real phone. On a board, the message with "Keep as text" may cover the field for up to 8 seconds.
- Second review (Gemini Neon, 2026-12-24): approve with two nits, both applied. The human read `replaceTitle` and approved it.
- After the review, CI (run `51622101202`) failed in the new test for a date typed before the page is ready: the first event still had the time of the server.
  `use-typed-date.ts` now asks the browser's clock in events. This small change was not in the second review.
- Next step: CI, then the merge after 004-T3 and the fix.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-24, Claude Opus 5.6, fix: a task added before the page is ready, approved for merge
- Gemini Neon reviewed it: approved, with nits that needed no change. The human approved the merge.
- CI did not run on this branch alone. It passed on 004-T6 (`467a1a8`, run `51625138368`), which has this fix in it: 145 e2e tests, no retries.
- Tests added: none (docs only).
- Next step: 004-T6.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, fix: a task added before the page is ready, ready for review
- The human asked for this fix. It is on `fix/task-added-before-ready`, from `main`.
- Problem: "Add a task" can be seen before React has taken over the page. Enter then made the browser send the form itself, which loaded the page again and lost
  the task. Text that was only typed was lost too, as soon as the page was ready.
- Done: the form in `tasks/quick-add.tsx` has an `action`. React then keeps an early submit and runs it when it is ready. All later ones go through `onSubmit`, as
  before. An effect takes over text that was only typed.
- Tests added: `e2e/early-input.spec.ts` holds the scripts back, so the early moment is certain. All 3 tests failed before the fix.
- Checked: the search form (an early submit opens the address of the search) and the settings form (has an `action` already) do not lose anything.
- For 004-T6, which changes the same file: an early task must look for a date too.

### 2026-12-24, Claude Opus 5.6, task 004-T3, approved for merge
- Gemini Neon reviewed the fixes at `3ed3f6c`: approved, no findings. The human approved the merge. T3 ticked.
- CI passed on `3ed3f6c` (run `51617644816`), e2e included. `task-detail.spec.ts:142` needed a second try: the first task it added right after the page opened did
  not appear. That fits the bug that `fix/task-added-before-ready` fixes, which is merged next. If it still happens after that, it has another cause.
- Tests added: none (docs only).
- Next step: the fix, then 004-T6.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T3, changes after the second review, ready for another look
- Gemini Neon asked for changes. I agree with every finding, and all are done:
  - A date for a task that is gone is no longer announced as saved. `setDates` answers `saved`, `gone` or `failed`.
  - "Remove" does nothing while "Save" is running. An "Undo" for a task that is gone takes it off the page.
  - Narrow rows: the date and the context share a line that has all the width up to the menu, and the focus ring goes around that line and the pills.
    Checked in pictures at 360px, in the list and in search.
  - The empty message area in the picker takes no room. The month buttons look disabled when they are. A refused zone does not refresh the page.
  - `loadSettings` reads the settings once for each request.
- Tests added: `e2e/date-details.spec.ts` (narrow rows, no dates on subtasks, a task that is gone while its date is saved) and a unit test for the refused zone.
- Not changed: the message of the merge commit `df4af9b`, because pushed history is not rewritten.
- Also: `reorder.spec.ts` looks for the empty message in the main area only. While the page loads, a hidden copy of it can exist for a moment.
- Checks: lint, typecheck and 1905 unit tests pass; the e2e files for dates, tags and dragging pass here.
- Next step: Gemini Neon's second look and CI, then the merge.

### 2026-12-24, Claude Opus 5.6, task 004-T3, ready for review
- Done: due dates on list rows, tag pages, search results, board cards and the detail; the date picker with time, start and the note about skipped
  times; "Change date…" in the menus; remove with "Undo"; "Today" and "Overdue" that go on by themselves. Code in `src/app/app/dates/`.
- Tests added: unit tests for the texts, the clock, the picker's logic and the store; 10 e2e tests in `e2e/dates.spec.ts`.
- Checks: lint, typecheck and 1904 unit tests pass. CI passed on `36ecc01` (run `51604090105`), e2e included, with one retry, see below.
- Different from `ui.md`: the date goes below the title by the width of the row, not of the screen; one timer for each minute instead of one for midnight and
  one for overdue; "Could not undo" shows in the floating message; the time field does not ask for the number keyboard.
- Also changed: saving the settings, and the first detection of the zone, refresh the page. Time limits of integration tests are higher (45 s, and 150 s for
  the longest), because a slow CI run went over the old ones in tests of 004-T9.
- **Found, older than this task, not fixed:** a task that is added before the page is ready (hydrated) is lost: the browser submits the form itself and loads the
  page again. Shown on the code before T3: 4 of 4. With the browser slowed six times, the field is visible but not ready for a median of 0.75 s before T3 and 0.95 s with it.
  It explains the retry in the second CI run (`51607429652`, `tasks.spec.ts:121`, whose log shows the page load), and probably the one in the first
  (`task-detail.spec.ts:142`). Both runs passed. It needs its own small task, with an e2e test that submits early.
- Not done: a check by hand on a real phone and with a screen reader; dates in a language other than English on screen.
- Next step: Gemini Neon's review and the second CI run. Then the merge, 004-T4 and the second half of 004-T6.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-24, Claude Opus 5.6, task 004-T9, approved for merge
- Gemini Neon reviewed `6bfcd7e`: approved, no findings. The human read `copy-queries.ts` (rule 4) and approved the merge. After that only `main` was
  merged in, with conflicts in this file alone. CI passed on `75c74e1` without retries (run `51597385207`), e2e included. T9 ticked.
- Tests added: none (docs only).
- Next step: check CI on `main` and production. Then CI and the reviews of 004-T3.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T9, ready for review
- Done: `moveOccurrence` ("Only this one"), `changeLaterOccurrences` ("This and all later ones", with the split), `endBeforeOccurrence` with undo, and
  `countMovedOccurrences`. Services only, nothing on screen. Rules in `domain/change-repeats.ts`, use cases in `service/change-repeats.ts`. No migration.
- Tests added: tables of moves and splits with both kinds of end; a property test with random changes; integration tests for the split, failures halfway,
  undo of ending, and isolation between users.
- Checks: lint, typecheck, 1251 unit and 475 integration tests pass. CI runs the end-to-end tests.
- **Please check, the human too (rule 4):** `src/modules/tasks/db/copy-queries.ts`: `detachCopy` and `findCompletedDates` are new, `insertCopy` changed.
- Choices to check: "later" goes by the dates the user sees, not the original ones (DEVLOG); a rule that is sent is taken as it is, one that is left out
  gets the times left; skipped occurrences do not come back either; "Only this one" has no undo; `setDates` keeps refusing a repeating task.
- Decided by the human for 004-T11: the weekday of the rule when all later ones move to another weekday (spec).
- Next step: Gemini Neon's review, the human's read, CI. Then the merge.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T0, part A approved
- Done: reviewed part A of `docs/specs/004-time/ui.md`, which Gemini Neon wrote (dates on rows, cards and the detail, the date picker, typed dates). The human
  approved it with the changes from the review, which are in the document now: dates on a line of their own on phones and board cards, "Due" for screen
  readers, where the focus starts in the picker, and smaller choices that were open.
- The spec says "quoted below the field" where it said "marked", for a phrase that is recognised while typing. The human approved that.
- Tests added: none (docs only). T0 is not ticked: parts B, C and D follow.
- Next step: 004-T3. Gemini Neon can write part B now, then C and D.
- Commands to verify: none

### 2026-12-24, Claude Opus 5.6, task 004-T6, first half approved for merge
- Gemini Neon reviewed the parser (`aa38081`) and the merge of `main` (`197970a`): approved, no findings. The human read `contracts/` 0.5.0 with the rules
  for unclear phrases (rule 4) and approved the merge. CI passed on `197970a` (run `51592804550`), e2e included.
- Tests added: none (docs only).
- Not done: marking, dismissing, "Keep as text" and the date field. So T6 is not ticked; this half follows 004-T3.
- Next step: check CI on `main` and production after the merge. Then 004-T9's review, and 004-T3 once `ui.md` part A is approved.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T6, first half (the parser), ready for review
- Done: `findPhrase` and `readDates` in `src/modules/tasks/domain/phrases/` read a date typed in a title or a date field. Pure code, no screen uses it yet.
  T6 stays open: marking, dismissing, "Keep as text" and the date field come after T3.
- The human added phrases to the spec's table on 2026-12-24: a time before the day ("5pm tomorrow"), "5:30pm", "5 pm", "sept", "tues" and "thurs".
- Tests added: 254 shared cases in `contracts/test-vectors/phrases/`, written by hand and checked with a separate script; property tests with random texts.
- Checks: lint, typecheck and 1719 unit tests passed before `main` was merged in. CI runs the rest.
- **Please check, the human too (rule 4):** `contracts/` 0.5.0, with the choices in `test-vectors/README.md`, "Phrases". What is not clear gives no date:
  "5pm tomorrow 6pm", "friday 5pm tomorrow", "march 5 pm", "12am".
- CI failed on `aa38081` (run `51586473305`): migration `0006` of 004-T8 was on the shared `test` database already, and an older test did not know it.
  `main` with 004-T8 is merged in now. The parser did not change.
- Next step: Gemini Neon's review, the human reads `contracts/`, CI. Then the merge.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T8, approved for merge
- Gemini Neon reviewed `e80790b`: approved, no findings. The human read migration `0006` and the new queries (rule 4) and approved the merge. CI passed
  on that commit without retries (run `51587500791`), e2e included. T8 ticked.
- Tests added: none (docs only).
- Problem noticed: all branches share the `test` database, so `0006` was there before the other branches knew it, and CI of 004-T6 failed on an older
  test (run `51586473305`). Taking `main` in after this merge fixes that.
- Next step: apply `0006` to `dev`, check CI on `main` and production, then take `main` into `feat/004-t6-typed-dates` and run its CI again.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T8, ready for review
- Done: starting and removing a repeat; completing, completing ahead and skipping an occurrence; undo and reopening; completed copies with their subtasks,
  left out of tag pages and search. Services only, nothing on screen. Rules in `domain/repeats.ts`, use cases in `service/repeats.ts` and `undo-schedule.ts`.
- Migration `0006_repeat_shape.sql`, approved by the human: `time_zone`, `start_days_before` and `start_time` on `task_repeats`, all nullable, with
  checks. It is applied on `test` only. ADR 0014 now says that a moved occurrence stays open.
- Tests added: tables of "what happens next" and of the dates after a moved occurrence; integration tests for two completions at once, a failure halfway,
  undo giving back exactly the same rows, deleting for good, and isolation between users.
- Checks: lint, typecheck, 1217 unit and 447 integration tests pass with `main` merged in. CI runs the end-to-end tests.
- **Please check, the human too (rule 4):** `drizzle/0006_repeat_shape.sql`; `db/repeat-queries.ts` and `db/copy-queries.ts` (new), and the changes in
  `queries.ts`, `schedule-queries.ts`, `tag-queries.ts`, `search-queries.ts` and `trash-queries.ts`, all under `src/modules/tasks/db/`.
- Choices to check: `setDates` on a repeating task answers `out_of_date` until 004-T9; `completeTask` on a repeating task needs the occurrence's date;
  removing only the repeat has no undo; skipping the current occurrence reopens the subtasks; undo is refused once the completed copy was reopened or deleted.
- Next step: Gemini Neon's review, the human's read, CI. Then the merge, and `dev` is migrated. 004-T9 starts on top of this branch meanwhile.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T2, approved for merge
- Gemini Neon reviewed `29a8c72`: approved, no findings. The human read the migration, the `userId` queries and `contracts/` (rule 4) and approved the
  merge. CI passed on that commit without retries (run `51582331213`), e2e included. T2 ticked.
- Tests added: none (docs only).
- Decided by the human for the next tasks: 004-T8 adds a second migration, `0006`, with the zone and start of a repeat; a moved occurrence stays open
  (ADR 0014); more phrases in 004-T6 ("5pm tomorrow", "5:30pm", "5 pm", "sept", "tues", "thurs").
- Next step: after the merge, migrate `dev`, check CI on `main` and that production's `/api/health` answers 200. Then the reviews of T8 and T6's parser.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 004-T2, ready for review
- Done: tasks can have an all-day or timed due date and a start. `setDates`, `removeDates` and `undoDates`; `createTask` with dates; pages and details show
  them. Migration `0005` creates every table and column of the plan and only adds things. Nothing on screen yet.
- Tests added: unit tests for valid dates; integration tests for every constraint, undo, trash and restore, other users, two server zones, and the indexes.
- Checks: lint, typecheck, 1159 unit and 396 integration tests pass locally. The e2e tests were not run locally; CI runs them.
- **Please check, the human too (rule 4):** `drizzle/0005_task_dates.sql`; `src/modules/tasks/db/schedule-queries.ts` and the end of `undoDates` (`userId`);
  `contracts/sync-protocol.md`, "Dates of a task" (0.4.0): a change of one date field sends all five.
- Decided by the human: the years 1970 to 2099 are checked by the service only, not by the database.
- Only removing dates can be undone. After the task moved to another list, or to the trash, "Undo" answers `out_of_date`.
- `test` has migration `0005` already. `dev` is migrated after the merge.
- Next step: Gemini Neon's review, the human reads the diff, CI. Then the merge.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, spec 004 with tasks 004-T1 and 004-T7, approved for merge
- One branch, `feat/004-t7-rule-engine`, brings all three into `main`: T7 was built on T1, and T1 on the spec. One CI run then covers them.
- Done: the Phase 3 spec, plan, tasks and ADRs 0013 to 0015; dates and time zones in `src/lib/dates` (T1); the rule engine in
  `src/modules/recurrence/domain` (T7). No screen or database change yet.
- Gemini Neon approved the plan, tasks and ADRs, T1 (`ee02e9b..ee16686`) and T7 (`ee16686..4cd542a`). It found the missing 0.3.0 entry in
  `contracts/CHANGELOG.md`: added in `9f2eebf`, no new review needed.
- The human approved the spec, plan and ADRs, and for `contracts/` (rule 4) version 0.2.0, correcting a published case when a country changes its clocks, and
  four choices in 0.3.0: day 31 leaves out shorter months and "last day" is a rule of its own; a rule starts on the next date that fits;
  nothing repeats after 2099-12-31; one strict spelling of a rule.
- Tests added: shared cases for time zones and repeat rules, property tests, and random rules compared with `rrule-temporal`.
- New dependencies: `temporal-polyfill` (ADR 0013); for tests only `fast-check` and `rrule-temporal` (ADR 0014).
- For later tasks: T10 and T11 must write "every month on the 31st" with `monthDayOf` and `yearDayOf`, or shorter months are left out. T8 must move a
  start that does not fit with `firstFittingDate`. Zones from outside are checked with `isValidTimeZone` before `src/lib/dates` gets them.
- Next step: CI on this branch, then the merge. Then T2.
- Commands to verify: `corepack pnpm check`

### 2026-12-24, Claude Opus 5.6, task 003-T11b, approved for merge
- Done: 119 browser test runs instead of 134. The human approved the list: 12 tests run at one size only, and 3 that other tests cover are gone. CI
  runs two at a time in each job, and prints the time of every test.
- **Before:** CI run `51442098334`, one worker: 24.2 minutes of test time; the browser jobs took 11.2, 7.0 and 12.0 minutes.
- **After:** three runs in a row on `66fb022` without retries: `51571853359`, `51573374733`, `51574795434`. 17.3 to 22.7 minutes of test time; the slowest
  browser job took 4.8, 4.6 and 6.6 minutes.
- With two workers, two tests first needed a retry, each because a time limit was too short (runs `51564215515` and `51569450630`). In CI a test now has 90 s and a
  check 20 s, as the search, tag and trash tests already had. A test that is really broken takes longer to fail there.
- Gemini Neon reviewed `4440453`: no findings. Only the time limits and docs changed after that; the human approved those and the merge.
- Tests added: none. No unit or integration test was removed.
- Next step: check CI on `main` and that production's `/api/health` answers 200. Then the Phase 3 branches, and T12 takes `main` in.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T11a, approved for merge
- Gemini Neon reviewed `ddf57d7`: approved, no findings. The human read `0004_search_joined_words.sql` (rule 4) and approved the merge. CI passed on
  that commit, e2e included. T11a ticked.
- Decided by the human: one deploy, an exception to expand and contract (ADR 0005). For one user, some minutes in which a search like "milk/eggs" can
  find nothing, without errors, are not worth a second column and a second migration. The migration runs in one transaction, so the column is never
  missing. After a rollback to older code the same gap is back until the new code is live again.
- Tests added: none (docs only).
- Next step: after the merge, migrate `dev`, check CI on `main` and that production's `/api/health` answers 200. Then T11b.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T11a, ready for review
- T11 is merged (`86c0a0c`): CI on `main` passed with all 134 e2e, production is deployed, and `/api/health` answers 200.
- Done: every part of words joined by punctuation is found: "eggs" finds "milk/eggs", and "anna@exa" finds "anna@example.com". ASCII punctuation
  becomes spaces in the generated `search` column and in the search. Migration `0004`; no new dependency; no change to the API or `contracts/`.
- Tests added: integration tests for the acceptance cases, file names, dates, HTML tags and title before notes; unit tests for the search text, with every
  ASCII character. The e2e "Enter searches at once" now searches "eggs". The new tests failed before the change.
- Checks: lint, typecheck, 434 unit and 352 integration tests pass locally. The e2e tests were not run locally; CI runs them.
- Measured on a temporary table on `test`: rebuilding the column and its index takes 1.5 s for 10,000 tasks. Searches use the index.
- **Please check, the human too (rule 4: `drizzle/0004_search_joined_words.sql`):**
  - The last statement, which makes the index again, is written by hand: drizzle-kit left it out.
  - The column is replaced in one deploy. ADR 0005 asks for expand and contract. The old code gives no errors with the new column, but until the new
    code is live, or after a rollback, a search with punctuation that joins words ("well-known", "milk/eggs") can find nothing. The strict way is a second
    column now, and dropping the old one in a later deploy.
- Known limits: "1.2" does not find "v1.2". A joined search finds its parts only next to each other and in that order.
- `test` has migration `0004` already, so a CI run of a commit without this branch fails on "well-kn" until this is merged. `dev` is migrated after the merge;
  until then, joined words are not found on previews and in local e2e.
- Next step: Gemini Neon's review, the human reads the migration, CI. Then the merge, `dev`, and a search on production. Then T11b.
- Decisions made: DEVLOG, "Searching \"eggs\" did not find \"milk/eggs\""; ADR 0011.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T11, approved for merge
- CI passed on `bff00ef` with all 134 e2e; the three jobs took 11.2, 9.7 and 6.4 minutes (limit 15). Gemini Neon's review and the human's approval
  (rule 4) are in the entry below. T11 ticked.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200. Then T11a, which has a migration (rule 4).
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T11, reviewed, `main` with three e2e jobs merged in, waiting for CI
- Gemini Neon reviewed `7ead6d6`: approved, with two optional nits. Both applied, one commit each: `2ddff6c` (a key for the column without an id)
  and `83ec8e6` (`CSS.escape` in `use-key-moves.ts`). They only apply that review, so no new review is needed (rule 6).
- The human read `board-queries.ts` and `column-queries.ts` (rule 4) and approved the merge once CI is green.
- `main` at `eac4678` is merged in: CI, README and this log only, both sides kept. No app code changed by it.
- New task T11b, asked for by the human: fewer and faster browser tests, after T11a and before T12.
- Tests added: none. After the nits, lint, typecheck, 428 unit and 350 integration tests, and the 19 board e2e pass locally.
- Next step: a full CI run on this commit, then tick T11 and merge it into `main`.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, chore: split the e2e tests in CI into three jobs, approved for merge
- Gemini Neon reviewed `1fff987`: approved, no findings. The human asked for the merge. CI passed on that commit: the three jobs took 10.6, 5.9 and
  7.8 minutes, with all 115 e2e. No rule 4 approval needed.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200. T11 takes `main` in with a merge.
- Commands to verify: the CI run of `main`

### 2026-12-23, Claude Opus 5.6, chore: split the e2e tests in CI into three jobs, ready for review
- Done, asked for by the human: CI runs the e2e tests in three parallel jobs, not two. On 003-T11's branch (`7ead6d6`, 134 tests) both jobs
  were stopped at the limit of 15 minutes; on `main` the slower one took 13.7. Branch `chore/split-e2e-ci-three`, from `main`, so without T11.
- The logs of the stopped jobs show no failed test, but they would not: CI's reporter prints failures at the end. So T11 still needs a full CI run.
- Tests added: none. `playwright test --list` gives 39, 38 and 38 of the 115 tests. The limit stays at 15 minutes.
- Checks: lint, typecheck, 389 unit and 323 integration tests pass locally. The e2e tests were not run locally: CI runs them in the new jobs.
- Next step: CI on this branch, Gemini Neon's review, then the merge. After it, T11 takes `main` in with a merge. No rule 4 change: the
  secrets and permissions of the job are the same.
- Commands to verify: the CI run of the branch

### 2026-12-23, Claude Opus 5.6, task 003-T11, `main` with T9 and T10 merged in, ready for review
- Done, asked for by the human: `main` at `acb0c77` is merged into the branch. More than keeping both sides, so please look at the merge commit too
  (review rule 6). The entry below describes T11 itself, which has not been reviewed yet.
  - `list-tasks.tsx` uses T9's `use-open-task.ts`. On a board, the focus goes to the next card in the same column when a card leaves.
  - Cards show the tags of a task. A card is narrow, so it shows one tag and "+N" on every screen (`isNarrow` in `tag-pills.tsx`).
  - `use-changes.ts`: `useChanges(kind, fallbackId)`, for tags and for the board. `use-pages.ts`: pages of a tag and of a column.
  - The "Column" field also shows in the task detail on the search and tag pages, for tasks in a list with columns.
- Tests added: a unit test and an e2e for the tags of a card that changes column.
- Checks: lint, typecheck, 428 unit and 350 integration tests, and all 134 e2e against a production build pass locally.
- Measured again with 5,000 tasks: the board's first query still takes 30 ms with the tags. Longest frame while dragging 16.8 ms at 360px and
  33.3 ms at 1280px. At 2560px it was 33 to 67 ms in three runs, and more while other programs were busy (limit 50). T12 should measure that on a quiet machine.
- CI: the slower e2e half took 12.4 minutes before this merge added 19 tests, and the job stops at 15. It may need a third part.
- Next step: Gemini Neon's review, the human reads the new queries (rule 4, files in the entry below), CI. Then the merge into `main`, T11a and T12.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T11, ready for review
- Done: a list can be shown as a board, and that is remembered. Columns can be added, renamed, moved and deleted, and their tasks are kept. Cards move
  within and between columns by mouse, touch, keyboard, the `…` menu and the task detail. No migration, no new dependency.
- Decided by the human: all columns share one scrolling area; "Move to column…" and the detail's "Column" keep the task's place in the list; cards
  have one height, with titles of at most 2 lines.
- Changed from the plan: the drag library does mouse and touch only. By keyboard it cannot move a card to a column that is out of view, so the board
  does that itself, with the same keys and messages (DEVLOG).
- Tests added: integration tests for column and place saved together, deleting a column, changes at the same time, and `describeIsolation` for every new
  export; unit tests for the store, the keyboard moves, the actions and the route; 18 e2e, the main ones at 360px dark and 1280px light.
- Checks: lint, typecheck, 361 unit, 281 integration and all 115 e2e tests against a production build pass locally.
- Measured with 5,000 tasks, headless Chromium on the laptop: longest frame while dragging 16.8 ms at 360px, 33.2 ms at 1280px, 50.1 ms at 2560px
  (limit 50, so a very wide window is just at it). The board's queries take 30 ms and 23 ms, 20 of them network.
- Not spelled out in the design, please check: list and board share one order, so moving a card also moves it in the list; a card dropped in an empty
  column keeps its place there, and one added in a column goes to the end of the list; the quick add at the top is hidden on a board; "Completed" is below the
  board; moving by keyboard shows the card at its new place at once, without the line that a mouse drag has.
- Known limits: a window much larger than 2560px could show over 200 cards. Touch was tested in emulated Chromium only. No screen reader was used by hand.
- Problems noticed outside this task: scrolling a long list before the page's scripts have started makes it jump back to the top. "a page that
  cannot be loaded can be tried again" in `e2e/long-list.spec.ts` can fail by it: once in three full runs here, and 0 of 18 when repeated. That list's code is as on `main`.
- Next step: Gemini Neon's review, and the human reads the new `userId`-scoped queries (rule 4): `src/modules/tasks/db/board-queries.ts` and
  `src/modules/lists/db/column-queries.ts`. It merges after T10; T9 is already in. It then takes in `main`, with T9's tag pills added to the cards, and
  Gemini Neon looks at that again (rule 6).
- Decisions made: DEVLOG, "A board where most cards do not exist, and a drag library that lost them".

### 2026-12-23, Claude Opus 5.6, task 003-T10, approved for merge
- Gemini Neon looked at the merge commit `b937d1f`: approved, no findings. The human approved the new queries before (rule 4) and asked for
  the merge. CI passed on `b937d1f`, with all 115 e2e. T10 ticked.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200. T11 takes `main` in with a merge. The entry
  below says what changed in `use-open-task.ts` and `task-row.tsx`; `task-rows.tsx` now has two row heights. Then T11a, before T12.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T10, `main` with T9 merged in, ready for a second look
- Gemini Neon reviewed `d67e803`: approved, no findings. The human read `src/modules/tasks/db/search-queries.ts` and approved it (rule 4).
  CI passed on that commit.
- Done: `main` with T9 is merged into the branch. More than keeping both sides, so please look at the merge commit again (review rule 6):
  - `use-open-task.ts`: T9's version stays. The address is now changed by `changeAddress` in `address.ts`, which search uses for `?q=` too.
  - `task-row.tsx`: T9's tag pills, "Subtask" label and list name, and T10's second line. A row with a second line has no "Subtask" label,
    because that line says "Subtask of <title>".
  - `search/page.tsx` and `search-view.tsx`: tags are on the results, and the task detail there has the tag picker.
- Tests added: e2e for putting a tag on a found task and seeing it on its row, also after a reload.
- Checks: lint, typecheck, 389 unit and 323 integration tests, and all 115 e2e against a production build pass locally.
- Next step: Gemini Neon's look at the merge commit, and CI. Then the merge into `main`, which the human has asked for. T11 comes last.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T10, ready for review
- Done: the search service, `GET /api/web/search`, and `/app/search` with a link in the sidebar and an icon in the bar on small screens.
  Tasks can be completed, opened, moved and deleted from the results. No migration and no new dependency.
- The first commit, `d41fe91`, only moves the open-task logic out of `list-tasks.tsx` into `use-open-task.ts`. T9's tag page can use it, and
  the second line in a row (`contextOf` in `task-row.tsx`). T9 and T11 may meet small conflicts there and in `layout.tsx`.
- Tests added: unit tests for the input, the route and the store; 46 integration tests for words, accents, punctuation, order, subtasks,
  trash and pages, with `describeIsolation`; 8 e2e, the main one at 360px dark and 1280px light.
- Checks: lint, typecheck, 342 unit and 300 integration tests, and all 105 e2e against a production build pass locally.
- Decided by the human: the address changes with `history.replaceState` (`ui.md` said `router.replace`); the message for more than 500
  characters; the gap below waits for its own task.
- **Known gap:** Postgres reads words joined by some punctuation as one, so "eggs" does not find "milk/eggs", and "example" does not
  find "anna@example.com". The beginning is found. The fix needs a migration: new task T11a, before T12 (ADR 0011).
- Not spelled out in the design, please check: every word must match, in the title or the notes; a task counts as a title match only when
  all words are in its title; a task that is completed, renamed or moved stays in the results until the next search; a subtask shows
  "Subtask of <title>"; "Showing results for…" is visible, not only for screen readers; the error has a "Try again" button.
- Known limits: query plans with 10,000 tasks are not measured yet (T12). No screen reader was used by hand.
- Next step: Gemini Neon's review, and the human reads the diff (rule 4: new `userId`-scoped queries in
  `src/modules/tasks/db/search-queries.ts`). Then the merge, by the rules in the entry below.
- Decisions made: DEVLOG, "Search results that are not copies, and what Postgres calls a word".
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T9, approved for merge
- Gemini Neon reviewed `ce4dab3`: approved, no findings. The human read the new `userId`-scoped queries (rule 4) and approved the merge.
  CI passed on `ce4dab3`. T9 ticked.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200. T10 and T11 take `main` in with a merge;
  the entry below says what they need to change for tags.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T9, ready for review
- Done: tags. Create, rename and delete them in the sidebar and on the tag's page; add and remove them in the task detail, a new one too;
  pills on rows; `/app/tags/[tagId]` with tasks and subtasks from every list, newest first. No migration and no new dependency.
- Tests added: integration tests for the `tags` service, tags on tasks, the pages and the count, with `describeIsolation` for every new export;
  unit tests for the store, the pages, actions, the route and what the picker offers; 9 e2e in `e2e/tags.spec.ts`, the main ones at 360px dark
  and 1280px light.
- Checks: lint, typecheck, 370 unit and 277 integration tests pass locally, and all 106 e2e tests against a production build.
- For T10 and T11, when they take `main` in: `TaskRowContent`, `TaskRows` and `TaskDetail` now need `tags` (from `loadTags()`), and `TaskState` has
  `tags`; TypeScript points at each place. `tasks/use-open-task.ts` is new: the open task and the focus, taken out of `list-tasks.tsx`. A row
  shows the name of its list with `listNameOf`, which a search page can use too.
- Not spelled out in the design, please check:
  - A tag added in the sidebar does not open its page; the focus goes back to "+ Tag", as for a folder.
  - "Add tag" is always a field, not a button. Enter takes the first match, and the last choice makes a new tag. Without a text Enter does nothing.
  - On small screens a row shows one tag and "+N". Names of tags and lists get shorter before the title does.
  - On a tag page the tag itself is not on the rows. Completing a task leaves it where it is.
  - On the open row, the pill of a tag has the colour of the row behind it, as the subtask count already had.
- Known limits: the number of tasks that a screen reader hears for a tag with over 100 tasks can be off after deleting a task whose subtasks
  have the tag too, until all are loaded or the page is opened again. No screen reader was used by hand. The tag queries are not measured with
  10,000 tasks: that is T12.
- Next step: Gemini Neon's review of this branch against `main`, then the human's approval and the merge.
- Decisions made: none that need an ADR. Tag names are not in the task store (ARCHITECTURE.md, section 3).
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T8, approved for merge
- Gemini Neon reviewed `247b496..cc43c72`: approved, no findings. The human read the delete queries (rule 4) and approved the merge.
  CI passed on `cc43c72`. T8 ticked.
- Decided by the human: T9, T10 and T11 are made at the same time. They need only T8, change no tables, and do not need each other.
- Rules for that:
  - One Claude Code session, one worktree and one branch for each task: `feat/003-t9-tags`, `feat/003-t10-search`, `feat/003-t11-board`. A session
    works on its own task only.
  - Only one e2e run or server on the laptop at a time. All use port 3000, and Playwright takes a server that already runs there, so it
    would test another task's build. The memory of the laptop does not allow for more either.
  - They merge one by one. A later branch takes `main` in with a merge, never a rebase, because it is pushed. If that changes code, or needs
    more than keeping both sides, Gemini Neon looks at the result again (review rule 6). CI must pass on the branch after it.
- Decided by the human for T9: a leading `#` in the name of a tag is dropped, so `#home` is saved as `home`, and `#` alone counts as empty.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T8, test fix after the approval, ready for a second look
- Gemini Neon approved `247b496` with no findings, and the human read the delete queries and approved the merge once CI is green. CI then
  failed on that commit: five tests in `e2e/trash.spec.ts`, in all three attempts. So it is not merged.
- Cause: the tests, not the app. In CI, far from the database, a save takes 1.0 to 1.5 seconds. The app sends them one at a time, and these
  tests look at a result that comes after 4 to 7 requests, with a limit of 5 seconds. The page showed the right result just after it.
- Done: that file waits up to 20 seconds, and `waitForSaves` up to 30. No app code changed.
- Tests added: none. With CI's delay added to each request on the laptop, the old file fails in the same five tests, and the new one passes 11 of 11.
- Next step: CI on this commit. Gemini Neon looks at the fix (review rule 6: it came after the second review), or the human says that it may
  merge without that. Then T8 is ticked and merged, and T9 starts.
- The human also confirmed that Gemini Neon reviewed T6 up to `768739b` and its later commits.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T8, ready for review
- T7 and the CI split are merged: CI passed on `53a4852` (e2e halves 9.7 and 5.1 minutes, limit 15), and `/api/health` answers 200.
- Done: delete a task, subtask or list, with "Undo"; the trash page with restore, delete for good and empty. No migration and no new
  dependency. The `trash` module coordinates; `tasks` and `lists` run their own queries (ADR 0012).
- Decided by the human: what has to change its place goes to the top. That is a task restored to the Inbox, a subtask that becomes a task,
  and what loses its list or its task for good (`plan.md` said "end of the Inbox").
- Tests added: a table of 19 cases for the restore rules; retries, failures halfway, changes at the same time, pages over both tables, and
  `describeIsolation` for every new export; unit tests for the store, actions, route and labels; 11 e2e, the main ones at 360px dark and 1280px light.
- Checks: lint, typecheck, 323 unit and 254 integration tests pass locally. In the full e2e run against a production build 96 of 97 passed.
  The one that failed ("deletes the open list") waited 5 seconds for the Inbox while the integration tests ran too. It now waits 15, and
  passed 16 times in a row under the same load. The full e2e run was not repeated after that; CI does it.
- Measured on `test`: a list with 5,000 tasks is deleted or restored in 0.2 s. Deleting it for good, with 3,000 tasks deleted before
  it, took 8.5 s at first and takes 0.5 s now (DEVLOG).
- Not spelled out in the design, please check: "Undo" shows the task when the server has answered, not before; a failed undo says so in the
  same place, until it is dismissed; opening the trash takes the "Undo" message away; dates are "today", "yesterday" or a date;
  a long title cuts off the end of the message on the screen; the trash page is read by the browser, so it shows its skeleton first.
- Known limits: the trash page keeps all loaded rows in the page. No screen reader was used by hand.
- Next step: Gemini Neon's review, and the human reads the diff (rule 4: new `userId`-scoped queries that delete data, in
  `src/modules/tasks/db/trash-queries.ts` and `src/modules/lists/db/trash-queries.ts`). Then the merge, and T9.
- Still open for the human, from before: whether Gemini Neon reviewed T6 up to `768739b`; trying T6 and T7 on production, T7 on a real phone;
  one moderate Dependabot alert on `main`, not looked into.
- Decisions made: DEVLOG, "A trash that is always up to date, and a delete that took 8 seconds".
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, chore: split the e2e job in CI, approved for merge
- Gemini Neon reviewed `1c918af`: approved, no findings. CI passed on that head: 37 tests in 7.3 minutes and 36 in 3.9, builds included.
  The halves differ in time; both 5,000-task tests are in the first.
- `main` with T7 is merged into the branch, to keep both sides' entries here. No rule 4 approval needed.
- Tests added: none.
- Next step: after the merge, check CI on `main`. Then T8 on `feat/003-t8-trash`.
- Commands to verify: the CI run of `main`

### 2026-12-23, Claude Opus 5.6, chore: split the e2e job in CI, ready for review
- Done, asked for by the human: CI runs the e2e tests in two parallel jobs, each with half of the tests. One job took 11.7 minutes on
  003-T7's branch and is stopped at 15, and T8 adds more tests. Branch `chore/split-e2e-ci`, from `main`, so without T7.
- Each half builds the app itself. That costs a second build, but needs no build passed between jobs. A failing half does not stop
  the other, and each uploads its own report.
- Tests added: none. `playwright test --list` gives 37 and 36 of the 73 tests.
- Next step: Gemini Neon's review, then the merge. No rule 4 change: the secrets and permissions of the job are the same.
- Commands to verify: the CI run of the branch

### 2026-12-23, Claude Opus 5.6, task 003-T7, approved for merge
- Gemini Neon reviewed the branch at `cf2c4d2`: approved, no findings, so nothing to apply. CI passed on that head with all 86 e2e.
  T7 ticked. No rule 4 approval needed.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200. Then T8 on `feat/003-t8-trash`.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T7, ready for review
- T6 is merged (`2723d1b`): CI and the production deploy passed, and `/api/health` answers 200.
- Done: open tasks and subtasks can be dragged by mouse, touch and keyboard, with a message for each step; "Move up" and "Move down" in
  their menus; a move that cannot be saved goes back, with a message. The server part is T4's `moveTask`. No migration.
- Trial of the drag library on 5,000 tasks, production build, headless Chromium on the laptop: no frame longer than 16.8 ms, at most 34
  rows in the page. It stays (DEVLOG). T12 measures again by hand.
- Tests added: unit tests for the move in the store, the page cursor, drop targets and the action; e2e by mouse, keyboard and menu at 360px
  dark and 1280px light, by touch, for subtasks, a failed move, quick moves in a row, and a drop after the last loaded task.
- Checks: lint, typecheck, 284 unit and 187 integration tests, and all 86 e2e against a production build pass locally.
- Fixed on the way: the library lost touches in a virtual list, so a drag on a phone hung; and a task dropped after the last loaded one
  would have been hidden.
- Dependency: `@hello-pangea/dnd` 18.0.1, as planned. Its last release is from February 2025.
- Not spelled out in the design, please check: the line shows at the top of the gap that opens for the task; a touch drag starts after a
  short press on the handle; over a place outside the list the message is "<title> is outside the list."; completed subtasks can be
  ordered too, completed tasks of a list cannot; the handle is a `<span role="button">`, because the library does not drag a `<button>`.
- Known limits: touch was tested in emulated Chromium only, not on a real phone or in Safari. No screen reader was used by hand.
- Next step: Gemini Neon's review. No rule 4 change: no new queries. Then the merge, and T8.
- Decisions made: DEVLOG, "Dragging in a list where most rows do not exist".
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T6, approved for merge
- Gemini Neon's follow-up review covered `d4f02c0` and `5faa911`, the commits since `768739b`: no findings, so nothing to apply.
  The human said the task has been reviewed, read the diff and approved the merge (rule 4). CI passed on the reviewed head `5faa911`. T6 ticked.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200. The human then uses the list view on
  production, the last open part of T6's acceptance. Then T7.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-23, Claude Opus 5.6, task 003-T6, ready for review
- Done: quick add, complete and reopen, the "Completed" section, "Move to list…", the "…" menu in a list page's header, task detail
  (title, notes, priority, list, subtasks), further pages, and the counts. No migration.
- Tests added: unit tests for the store, the actions and the `GET` routes; integration tests and `describeIsolation` for the counts;
  e2e for every action, refused values, failed saves and lost answers, at 360px dark and 1280px light, and for 5,000 open tasks: each
  shows once, with at most 200 rows in the page.
- Checks: lint, typecheck, 264 unit and 187 integration tests, and all 73 e2e against a production build pass locally.
- Found by the tests: Next.js does not always send server actions one at a time (`plan.md` corrected, DEVLOG). The store now does.
- Found by CI, which is far from the database: "Completed" stayed empty until every save was done. Tasks completed just now show at once.
- Dependency: `@tanstack/react-virtual` 3.14.34, as planned. Not the newest, because of pnpm's release-age rule.
- T5's nit is done: the shell has one status region outside the drawer, so "List added." is still there when the drawer closes.
- Not spelled out in the design, please check: one "Saving…" / "Saved." message for title and notes together, at the bottom of the
  detail; if another task is opened while a text cannot be saved, the list says so and the text is there again when the task is opened;
  a task that is moved to another list stays open in the detail; from 768px to 1023px the list behind the detail is dimmed.
- Known limits: after going to another page, a change from another tab within the last 10 seconds of an own change may show only
  after the next load. Frame times are not measured yet (T7, T12), and no screen reader was used by hand.
- Next step: Gemini Neon's review, and the human reads the diff (rule 4: new `userId`-scoped queries in
  `src/modules/tasks/db/queries.ts`). After the merge the human uses it on production (T6's acceptance).
- Decisions made: DEVLOG, "Undoing one failed change without losing the others".
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-22, Claude Opus 5.6, task 003-T5, approved for merge
- Gemini Neon reviewed `7c80988`, `10d534a`, `01322c1` and `7738c92`: no bugs, one nit, may merge. CI passed on the branch head with
  all 44 e2e. T5 ticked. No rule 4 approval needed.
- Nit not applied: on small screens a screen reader may miss "List added.", because the drawer that holds the message closes. The
  focus moves to the new list's page, which tells the user the same. Revisit when T6 or T8 adds a status region for the whole shell.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200. Then T6 on
  `feat/003-t6-list-view`, which also covers the "…" menu in a list page's header, the counts, and the second line of the empty state.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-22, Claude Opus 5.6, task 003-T5, second review applied, two changes to review
- T4 is merged (`707f3e2`): CI and the production deploy passed, and `/api/health` answers 200. `main` is merged into this branch.
- Gemini Neon reviewed `e0695ca..d930d14`: nothing blocking, two nits, both applied in their own commits. Saving again after a lost
  answer no longer adds a second list or folder; the skip link cannot be reached behind the open drawer.
- New, decided by the human: adding a list opens it (`01322c1`). The drawer closes and the focus goes to the page. Adding a folder
  stays where it is. `ui.md` says so. This is not from the review, so it needs a second review before the merge (rule 6).
- Also new: Escape pressed right after opening a "…" menu closed the drawer too (`7738c92`). The menu shows just before it takes the
  focus. CI found it: the keyboard test passed only on its second try. This needs a second review as well.
- Tests added: e2e for that Escape, for a lost answer (list and folder), the skip link behind the drawer, and opening a new list by keyboard at both
  sizes. They failed before the changes.
- The tests wait up to 15 seconds for a new list's page. On a server that has just started, the first save took just over 5 seconds: it
  waits for the time zone to be saved first. The trace showed the page arriving; it did not hang.
- Known limit: if the answer was lost and the user changes the name before saving again, the list keeps the first name.
- Checks: lint, typecheck, unit, integration and all 44 e2e against a production build pass locally.
- Next step: Gemini Neon reviews `01322c1` and `7738c92`, then the merge.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-22, Claude Opus 5.6, task 003-T5, ready for review
- T0 is merged (`926c9ca`): CI and the production deploy passed, and `/api/health` answers 200. T5 does not need T4.
- Done: colour tokens; the shell with a sidebar (a drawer below 1024px); `/app` is the Inbox, `/app/lists/[listId]` a list; add,
  rename and order lists and folders; put a list in a folder; delete a folder. Settings work inside the shell.
- Tests added: unit tests for the actions and for "Move up" and "Move down"; e2e for every action, by mouse and by keyboard only, at
  360px dark and 1280px light, for a refused name, a failed save, a change to something gone, an unknown list and an ended
  session. The auth and settings e2e pass, changed only where they named the old header and home page.
- Checks: lint, typecheck, unit, integration, and all e2e against a production build pass locally.
- Not spelled out in the design, please check: adding a list does not open it; an error stays above the lists when its row is gone;
  the page shows only "No tasks yet.", because the design's second line points to the quick-add field, which comes in T6.
- Not done / next step: the design's "…" menu in the header of a list page and the open-task counts come with T6. Gemini Neon's
  review, which needs a look at the preview too. No rule 4 change: the queries are T3's.
- Decisions made: DEVLOG, "Menus, dialogs and a drawer without a component library".
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-22, Claude Opus 5.6, task 003-T4, approved for merge
- The human read the diff and said it may merge (rule 4). Gemini Neon's review was already applied. T4 ticked.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200. Then finish T5 on
  `feat/003-t5-app-shell`.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, task 003-T4, second review applied
- Gemini Neon reviewed `184512b..1076f5b`: no bugs, one nit. Applied: a cursor for completed tasks now refuses an empty or missing
  date instead of reading it as 1970. The commit only applies that suggestion, so no new second review is needed (rule 6).
- Tests added: the four wrong dates in the cursor test.
- Next step: the human reads the diff and says whether it may merge (rule 4).
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, task 003-T4, ready for review
- T3 is merged (`eedd30d`): CI and the production deploy passed, and `/api/health` answers 200.
- Done: the `tasks` service. Create, edit, complete, reopen; subtasks; move within a list and to another list; pages of open and
  of completed tasks; one task with notes and subtasks. No screen uses it yet (T6). No schema change, no new dependency.
- Tests added: unit tests for titles, notes and priorities; integration tests for every function, including 1,000 keys in one
  gap, two moves at once, a failure halfway through moving a task with subtasks, paging while tasks change, tasks crossing
  between two lists, and `describeIsolation` for every export.
- Checks: lint, typecheck, unit and integration tests pass locally. Without the lock or without the retry, tests fail.
- Longest key after 1,000 moves into one gap: 169 characters (DEVLOG). The committed test computes those keys and stores them;
  219 real moves through the service, run once, wrote the same keys.
- Not spelled out in the plan, please check: new tasks and tasks from another list go to the top, as in the UI design (T0, not
  yet approved); a subtask cannot move to another list or have subtasks (`not_found`); repeating "complete" on a completed task
  does not complete a subtask reopened since; an open subtask can be added to a completed task.
- Not done / next step: Gemini Neon's review, and the human reads the diff (new `userId`-scoped queries, rule 4). The counts
  that the UI design shows (open, completed, subtask progress) are left for T6, which that design's review assigns them to.
- Decisions made: DEVLOG, "Which list to lock, when the task itself can move".
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, review of 003-T0 (`ui.md`, parts A and B)
- Gemini Neon wrote the design; Claude Code reviewed it. Every UI criterion in the spec has a screen or state. The contrast
  of the colour pairs was calculated and holds. Fixes are in their own commit, after the original.
- Settled where the design left a choice: new and moved-in tasks go to the top of a list; one "Completed" bar under the
  open tasks; notes save by themselves; deleting a folder asks first; search updates while typing.
- Changed: no `maxLength` (it cuts pasted text silently, against the spec); a failed quick add does not overwrite the input;
  hover and selection differ in dark mode; board columns load their own pages.
- Added: the open task is in the URL (`?task=<id>`); focus rules for the task detail; the counts are assigned to T6.
- The human approved the design with these changes on 2026-12-22. T0 ticked, both parts.
- Next step: T4's review and merge, then T5 on `feat/003-t5-app-shell`.
- Commands to verify: none (docs only)

### 2026-12-22, Claude Opus 5.6, task 003-T3, approved for merge
- Gemini Neon reviewed `817246e..ba66d79`: no findings, so nothing to apply. The human read the diff and said it may merge
  (rule 4). CI passed on the reviewed head. T3 ticked.
- Tests added: none (docs only).
- Next step: after the merge, check CI on `main` and that production's `/api/health` answers 200. Then T4 on
  `feat/003-t4-tasks-service`. T5 also needs T0 part A merged.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, task 003-T3, ready for review
- T2 is merged (`b285212`): CI and the production deploy passed, `/api/health` answers 200, and Neon `dev` is migrated.
- Done: the `lists` service. Inbox on first use; create, rename and move lists and folders; move a list into or out of a
  folder; delete a folder and keep its lists. No screen uses it yet (T5). No schema change.
- Tests added: unit tests for names and for failure results; integration tests for every function, including two Inbox
  creations at once, two moves to the same place at once, a failure halfway through deleting a folder, other users' ids,
  and `describeIsolation` for every export.
- Checks: lint, typecheck, 179 unit and 130 integration tests pass locally. With the lock removed, four tests fail.
- Dependencies: added `fractional-indexing` 4.0.0 here and not in T4, because ordering lists needs it already.
- Changed for all integration tests: the time limit is 15 seconds instead of 5 (`vitest.config`). Tests of a service need
  many round trips, and CI is about 130 ms from the database.
- Not spelled out in the plan, please check: renaming or moving the Inbox answers `not_found`; sending the same "create"
  twice answers with the existing list and does not change it; lists share one order across folders.
- Decisions made: DEVLOG, "What to lock when lists change places".
- Next step: Gemini Neon's review. Rule 4 asks the human to read a diff that touches `userId` scoping. This branch adds new
  scoped queries, so the human reads it too.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, task 003-T2, approved for merge
- Gemini Neon reviewed `95c41d7..93e6708`: no findings, so nothing to apply. The human read the diff and said it may merge
  (rule 4). CI passed on the reviewed head. T2 ticked.
- T1: the human signed in on production after its merge, which was the last open part of its acceptance.
- Tests added: none (docs only).
- Next step: after the merge, check that production migrated and `/api/health` answers 200, and migrate Neon `dev`. Then T3
  on `feat/003-t3-lists-service`.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, task 003-T2, ready for review
- T1 is merged (`f1b787c`): CI passed, and production's `/api/health` answers 200. **Still open for T1:** the human signs in
  on production once.
- Done: migration `0002` (the `unaccent` extension and the `daybook` search configuration) and `0003` (`folders`, `lists`,
  `list_columns`, `tasks`, `tags`, `task_tags`), with the schema files of the `lists`, `tasks` and `tags` modules. Both only add.
  They are applied to Neon `test`, not to `dev` or production. No service or screen uses the tables yet.
- Tests added: `src/modules/tasks/db/schema.integration.test.ts` tries in SQL every link, value and delete that the database
  must refuse, the byte order of `position`, the search column, and deleting a user.
- Checks: lint, typecheck, 163 unit and 92 integration tests pass locally. E2e runs in CI only (no screen changed).
- The first CI run failed: one new test passed the 5-second limit, because CI is about 130 ms from the database. The tests
  now need fewer round trips; the limit is unchanged.
- For T3 and later: `pg` closes the connection when a query outside a transaction fails, so a refused insert costs a new
  connection. Where a refusal is expected, use `on conflict` or a transaction.
- Also tried in a rolled-back transaction with 10,000 tasks: list, completed and trash pages read from their index without
  a sort. Search scanned the table (1 ms) in this small sample; T12 checks it on realistic data.
- Not spelled out in the plan, please check: column names are limited to 100 characters, like lists; `folders`, `lists` and
  `list_columns` also have an index by owner and position; subtasks may only be tied to a parent of the same user, so
  keeping them in the parent's list and one level deep is the service's job (T4).
- Next step: Gemini Neon's review; the human reads the diff (rule 4: migrations). After the merge, migrate Neon `dev`.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, task 003-T1, approved for merge
- Done: the human read the diff, said it may merge (rule 4), and confirmed that Google sign-in works on the preview.
  CI passed on the reviewed head `35d059f`. T1 ticked.
- Tests added: none (docs only).
- Next step: after the merge, check production `/api/health`, and the human signs in on production once (the last part of
  T1's acceptance). Then T2 on `feat/003-t2-tables`.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, task 003-T1, second review applied
- Gemini Neon reviewed `bc87fa9`: changes requested, two findings.
  - Test migrations went through the pooler: fixed, `src/test/global-setup.ts` now uses the direct address.
  - Unhandled rejection after a health-check timeout: not a bug, so `health.ts` is unchanged. `Promise.race` attaches
    handlers to every promise it gets, so the late rejection is handled. Checked by running it (0 unhandled, against 1
    for a control without a handler), and the suggested test was added to keep it so.
- **Not merged.** Waiting for the human: reading the diff (rule 4) and a Google sign-in on the preview.
- Next step: see `docs/progress/claude-code.md`.
- Commands to verify: `pnpm check`

### 2026-12-22, Claude Opus 5.6, task 003-T1, ready for review
- Done: `getDb()` is now a `pg` pool with transactions, through Neon's pooled address (derived from `DATABASE_URL`, so no
  environment variable changed). Better Auth runs with `transaction: true`. Migrations go through `pg` too.
- Fluid compute is on. Measured on a preview with a temporary route, since removed; the numbers are in ADR 0009.
- Differs from the plan: Better Auth creates the session after its transaction. A failed sign-in can no longer leave a
  user without a Google account, but can still leave one without a session, as before. ADR 0009 and T1 are corrected.
- Dependencies: added `pg`, `@types/pg`, `@vercel/functions` (planned); removed `@neondatabase/serverless` (unused).
- Tests added: rollback and commit; a sign-in that fails to save the account (seen failing with transactions off); the
  pooled address; a lost idle connection; the health check when the database never answers.
- Next step: Gemini Neon's review; the human reads the diff (rule 4) and signs in on the preview. After the merge, the
  human signs in on production.
- Commands to verify: `pnpm check`

### 2026-12-22, Claude Opus 5.6, spec 003 approved
- Done: Gemini Neon approved this branch with three nits, all applied: separately deleted tasks move to the Inbox and stay
  in the trash when their list is deleted for good; the subtask index starts with `user_id`; an index on
  `(user_id, deletion_id)`. Also added: the database refuses to delete a list that still has tasks.
- The human approved the spec, plan, tasks and ADRs 0009 to 0012, and asked for this merge.
- At the human's request, the team docs now say that Claude Code writes all code; DeepSeek gets no more tasks. Gemini Neon
  has not seen that change; the human asked for it in this merge.
- Tests added: none (docs only).
- Next step: T1 (Claude Code) on `feat/003-t1-transactions`; T0 part A (Gemini Neon).
- Commands to verify: none (docs only).

### 2026-12-22, Claude Opus 5.6, spec 003 plan and tasks written
- Done: Gemini Neon approved `docs/002-close` with no findings; merged as `ab87bb1`. The human answered spec 003's
  questions (all recommended). Wrote `plan.md`, `tasks.md` (T0 to T12) and ADRs 0009 to 0012, all proposed.
- Tried on Neon `test`, in a transaction that was rolled back: the planned indexes, search setup and queries on 20,000
  rows. Results are in `plan.md`.
- Spec changed after the answers: a search matching most tasks may scan the table (still under 50 ms); paging covers
  changes in the same tab; two trash rules added for items that were deleted separately.
- Owners: every coding task is Claude Code's, as the human decided on 2026-12-22 (DeepSeek gets no tasks after 002-T7).
  The team tables in AGENTS.md, WORKFLOW.md and PLAN.md still list DeepSeek; changing them needs the human's word.
- Tests added: none (docs only).
- Next step: Gemini Neon reviews this branch; the human approves the spec, the plan and the ADRs. No code before that.
- Commands to verify: none (docs only).

### 2026-12-22, Claude Opus 5.6, spec 002 closed, Phase 1 done
- Done: Gemini Neon approved `docs/002-t8-results` with no findings; merged as `d075339`. Checked every acceptance
  criterion of spec 002 against its tests or a recorded live check, and ticked them all.
- Three criteria had no direct evidence yet, so they were checked now:
  - Untrusted `Origin` on sign-out: production answers 403 `INVALID_ORIGIN` (sign-in was checked in T8).
  - Failed migration: `pnpm db:migrate` against an unreachable database exits non-zero, and `vercel-build.mts` stops at
    the first script that does. Not exercised on Vercel itself: that the previous deployment keeps serving after a
    failed build is Vercel's behaviour, not something we tested.
  - `/debug` gate: `e2e/error-test.spec.ts` is unchanged since spec 001, and production answers 404.
- Tests added: none (docs only).
- Next step: the human answers spec 003's open questions; then the plan.
- Problems noticed outside this task: the moderate Dependabot alert on `main` is still not looked into.
- Commands to verify: none (docs only).

### 2026-12-22, Claude Opus 5.6, task 002-T8, merged and verified on production
- Done: Gemini Neon reviewed `f9e0c44..1b74290`: approve, no findings, so nothing to apply. The human approved the
  diff. Merged as `5fef6d9`; lint, typecheck, 211 unit and integration tests, and CI on `main` passed. T8 ticked.
- Real Google sign-in, done by the human: works on production, and on the preview of `docs/002-t8-results` at its
  branch URL.
- Neon, checked read-only: `main` holds one user and one session, from the production sign-in (14:40:26 UTC). The
  preview's session is in `dev` (14:40:41 UTC) and not in `main`. It reused the `dev` user from the localhost sign-in
  of 2026-12-19, so this run did not create a new user through the proxy; the integration tests cover that.
- Foreign host, tried against live production:
  - A sign-in state made by a foreign host with its own proxy secret, sent to production's callback with a fake code:
    redirected to production's `/?error=state_mismatch`, no session cookie. Google's consent page was skipped.
  - Starting sign-in with a foreign `Origin`: 403 `INVALID_ORIGIN`. With a foreign `callbackURL`: 403
    `INVALID_CALLBACK_URL`.
- Production's own sign-in asks Google for production's own callback. That it goes direct, with the state cookie check,
  is proven by the integration test, not separately on the live site.
- Problems noticed outside this task: GitHub reports one moderate Dependabot alert on `main`; not looked into.
- Next step: close spec 002, then the Phase 2 spec.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, task 002-T8, implementation and self-check
- Done: previews sign in through production's Google callback (ADR 0006). `auth-options.ts` holds what differs between
  local, production and preview; `env.ts` requires `OAUTH_PROXY_SECRET` (32 characters or more) on Vercel only. Better
  Auth's errors now go to our landing (`onAPIError.errorURL`, the T5 note). The sign-in button sends an absolute error
  URL, because cancelling on a preview would otherwise end on production's landing.
- Tests added: unit tests for the environment rules and per-environment options; `oauth-proxy.integration.test.ts` runs
  a preview and production together with only Google faked; one e2e test for the button's request. The relative
  `callbackURL: "/app"` is tested end to end and returns to the preview, so it stays relative.
- Checks: lint, typecheck, 156 unit, 55 integration and 31 e2e tests (production build) pass locally.
- Checked on this branch's real preview, up to Google: it opens at both the branch URL and the deployment URL, both ask
  Google for production's callback, and a foreign `callbackURL` gets 403. In Vercel, `OAUTH_PROXY_SECRET` is one entry
  for Production and Preview (value not viewed).
- **Not done, needs the merge first** (production must run the plugin): real sign-in on production and on a preview;
  check that the preview's user and session are in Neon `dev` and not `main`; a real sign-in from a foreign host.
  Record the results here and tick T8 on a small `docs/` branch. T8 stays unticked until then.
- Decisions made: DEVLOG entry on the shared secret; ADR 0006 clarified: the secret, not production's host pattern, is
  what stops a foreign host. The human approved keeping the pattern.
- Problems noticed outside this task: the e2e test "clears the saved status after leaving and returning" (T7) failed
  once ("Settings saved." never appeared), then passed 16 repeats and a full run. A full run on `main` passed too. Cause
  not found.
- Next step: Gemini Neon reviews; then the human reads the diff (rule 4).
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm test:e2e`

### 2026-12-22, Claude Opus 5.6, task 002-T7, review of DeepSeek's work, merged
- Verdict: complete and close to `ui.md`; queries are scoped by `userId` and there is no schema change. DeepSeek's
  work ends at `e40ff0c`; the fixes are separate commits after it.
- Fixed:
  1. After a save, the form went back to the old values on screen (React resets a form after its action), so
     saving again stored the old settings over the new ones.
  2. Saving after the session ended showed "Could not save" and stayed on the page. The form swallowed the
     action's redirect, and `src/proxy.ts` (T6) redirected the action's own request when the cookie was gone.
  3. `isValidTimeZone` accepted offsets such as `+05:30`, which are not IANA names. `plan.md` updated.
  4. The isolation test listed the service functions by hand, so a new export could skip it. It now takes the module.
  5. `saveSettings` caught unexpected errors, so they never reached error reporting. They are now thrown.
  6. Switching browser tabs cleared validation errors. Messages now clear only when the user leaves the page.
- Checks: lint, typecheck, 169 unit and integration tests, and 30 e2e tests against a production build pass
  locally. Settings page checked in a screenshot at 360px. Not checked: Safari, Firefox, a screen reader.
- **No second review:** the human asked for the merge directly, so Gemini Neon has not reviewed T7.
- Problems noticed (not fixed, already on `main` before T7):
  - Prefetching a link to `/`, `/app` or `/app/settings` starts the session query and then cancels it, so Better Auth
    logs "Failed query" errors in production logs. Pages work. Probable fix: `await connection()` before the
    session read in `getSession()`, so prefetches stop earlier; not tried yet.
  - The layout and the page each read the session and settings, so a page load queries them twice (`cache()`).
- Next step: T8. See also the T5 review entry below: `onAPIError.errorURL` for a lost sign-in state.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm test:e2e`

### 2026-12-22, DeepSeek v4.1 Flash 1214, task 002-T7
- Done on `feat/002-t7-user-settings` (from the latest `main`):
  - `src/modules/settings/domain/settings.ts`: `Settings`, `WeekStart` (0/1/6), `isValidTimeZone` (Intl accepts,
    stored as received), `parseWeekStart`, `resolveSettings` (UTC/Monday defaults, `timeZoneStored`),
    `buildTimeZoneOptions` (UTC first, sorted IANA names plus valid extras such as stored/browser aliases).
  - `db/queries.ts`: `findSettings`, `upsertSettings`, and `saveDetectedTimeZoneIfUnset` (one conditional
    `insert ... on conflict do update ... where user_settings.time_zone is null`).
  - `service/settings.ts`: `getSettings(userId)`, Zod-validated `updateSettings(userId, input)` returning typed
    field errors, and `saveDetectedTimeZone(userId, timeZone)`; no schema change.
  - `/app/settings` page (title `Settings — Daybook`, static heading/subtitle, suspense fallback `Loading
    settings…`), server actions `saveSettings`/`detectTimeZone` (session first), `SettingsForm` client
    component: server-built select list, browser zone pre-selection via `useSyncExternalStore`, helper text,
    browser-zone shortcut, week start radios, busy/saved/validation/error states, feedback cleared when the
    page is hidden. `TimeZoneDetector` mounted in the `/app` layout when `timeZoneStored` is false.
  - T7 UI links: `Settings` nav item with active state, `/app` link `Manage time zone and week start`.
- Tests added:
  - `settings.test.ts`: `isValidTimeZone`, `parseWeekStart`, `resolveSettings`, `buildTimeZoneOptions`.
  - `actions.test.ts`: session check first, form parsing, exact validation messages, saved/error results,
    `detectTimeZone`.
  - `settings.integration.test.ts`: defaults, detection once/never replaced/invalid/race, update create/update/
    invalid/missing, and `describeIsolation` for all three service exports.
  - `e2e/settings.spec.ts`: detection on first load, stored zone kept, link/nav active, browser pre-select and
    shortcut, save + reload, leaving/returning clears status, invalid time zone message.
  - Checks: lint and typecheck pass; 166 unit + integration tests and 27 e2e tests pass (e2e with
    `--workers=1`, the CI setting); `corepack pnpm build` passes.
- Not done / next step: reviews (Claude Code, then Gemini Neon). T7 is not ticked until merged.
- Decisions made: DEVLOG "Pre-selecting the browser time zone without a hydration mismatch".
- Problems noticed outside this task: `corepack pnpm check` still fails on this machine because the script calls
  `pnpm` by name (its three steps pass separately). With the default 6 local Playwright workers on the dev
  server, the existing T6 sign-out test's 5 s URL wait can flake under load; `--workers=1` passes all 27.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`,
  `corepack pnpm test:e2e` (locally with `--workers=1` or a running dev server)

### 2026-12-22, Claude Opus 5.6, tasks 002-T5 and 002-T6, merged
- Done: the human approved the T5 design, signed in with a real Google account on localhost, and said both may
  merge. Ticked T5 and T6 and merged `docs/002-t5-ui-design`, then `feat/002-t6-sign-in-protected-routes`.
- Not done / next step: T7 (DeepSeek) and T8 (Claude Code) can start, each on a new branch from `main`.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-22, Claude Opus 5.6, task 002-T6, second review applied
- Gemini Neon reviewed `b229ea1..b34957a`: approve with nits, no bugs.
- Applied: a sign-in error from the callback stayed on screen while the user retried. A retry now clears it; e2e
  test written first.
- Not applied: `useId()` for the ids inside the Google logo. The logo appears once per page, so they cannot clash.
- Checks: lint, typecheck, 120 unit and integration tests, and 20 e2e tests against a production build pass locally.
- Next step: the human approves T5, tries one real Google sign-in on localhost, and may read `015bdc8` (it changes
  `session.ts`). Then merge T5, then T6, and tick both.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-22, Claude Opus 5.6, task 002-T6, first review of DeepSeek's work
- Verdict: follows the task and `ui.md`; redirects, stale cookie and the `/debug` gate work. DeepSeek's work ends
  at `90de785`; the fixes are separate commits after it.
- Fixed:
  1. `next build` failed without the sign-in variables: prerendering `/` reached `getAuth()` before `headers()`.
     The bug was in `getSession()` (T3), but T6 is the first page to use it. Failing test written first.
  2. The Google "G" showed at about 9px instead of 18px, because the SVG kept the padding of Google's 40px button
     file. Now cropped to the "G" at 20px, its size in that file. The light and dark files have the same "G".
  3. Google Sans had no fallback, so the label showed in the browser's default font until it loaded, and every
     page preloaded it. It is now loaded by the button only, with a sans-serif fallback.
  4. The sign-out error banner did not line up with the header between 640px and about 930px.
  5. Test gaps: sign-out now proves the session row is gone (the old cookie is refused), not only the cookie;
     added the Back-button reset and the `__Secure-` cookie name. Removed an outdated comment.
- Left: the `/app` layout and page each read the session, so one page load queries it twice. React's `cache()`
  around `getSession()` would fix it; it is an improvement to the auth module, not a T6 bug.
- Checks: lint, typecheck, 93 unit and 27 integration tests, and 19 e2e tests against a production build pass
  locally; the build passes with and without the sign-in variables. Landing and shell checked in screenshots
  (landing also in dark mode, before fixes 2 and 3). Not checked: a real Google sign-in, and Safari or Firefox.
- Next step: Gemini Neon's second review. Merge only after the human approves T5 and it is merged.
- Commands to verify: `corepack pnpm check`, `corepack pnpm test:e2e`

### 2026-12-22, DeepSeek v4.1 Flash 1214, task 002-T6
- Done on `feat/002-t6-sign-in-protected-routes` (branched from `main`; `ui.md` was read from
  `origin/docs/002-t5-ui-design` at `7bda02f` because T5 is not merged yet):
  - `/` signed-out landing (`src/app/page.tsx`, `sign-in-button.tsx`, `google-g-logo.tsx`, `sign-in-error.ts`):
    server `getSession()` redirect to `/app`, `?error=` mapping (`access_denied` and generic, raw value never
    rendered), Google button with the standard gradient "G" from Google's `signin-assets.zip`, Google Sans
    Medium, busy/spinner state and client error banner. Session and `searchParams` reads sit in `<Suspense>`
    with the same static card and an empty `h-11` button slot.
  - `/app` shell (`src/app/app/layout.tsx`, `app-header.tsx`) and placeholder home (`src/app/app/page.tsx`):
    skip link, `<header>`, `<nav aria-label="Primary">` with Home (`aria-current="page"`), single `<main
    id="main-content" tabIndex={-1}>`, Sign out button (`authClient.signOut()` then
    `window.location.replace("/")`) with inline error banner. `requireSession()` runs in the layout and each
    page, inside `<Suspense>`. No Settings link yet (T7).
  - `src/proxy.ts`: `/debug` and `/api/debug` gate unchanged; `/app` paths with no session cookie redirect to
    `/` via `getSessionCookie`; `/` is never redirected there.
  - Root metadata (`Daybook`, `Personal task manager.`), Google Sans variable font and Geist body font in
    `globals.css`.
- Tests added: `src/app/sign-in-error.test.ts` (4 unit cases); `src/proxy.test.ts` extended for `/app`
  redirects and pass-throughs (9 cases total); `e2e/auth-routes.spec.ts` (7 tests: signed-out redirects,
  signed-in redirect, shell, sign-out, failed sign-out, stale cookie) and `e2e/sign-in.spec.ts` (5 tests:
  landing card, callback error mapping, busy state, failed request). 118 unit + integration tests and 18 e2e
  tests pass locally; `corepack pnpm build` passes.
- Not done / next step: reviews (Claude Code, then Gemini Neon). T6 is not ticked until merged. If the human
  changes `ui.md` before approving T5, rebase this branch on it.
- Decisions made (link DEVLOG or ADR): none new; followed the approved plan and `ui.md`. Google Sans sets
  `adjustFontFallback: false` because Next.js has no metric override for it (the build warned otherwise).
- Problems noticed outside this task: T5 was not merged yet, but the human asked for T6 from `main`; noted
  under Current state. No other new problems.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`,
  `corepack pnpm test:e2e` (with `corepack pnpm dev` running locally)

### 2026-12-22, Claude Opus 5.6, task 002-T5, review of Gemini Neon's `ui.md`
- Verdict: complete and buildable; every screen and state for T6 and T7 is there. Gemini's original is `30ce6c8`;
  the fixes are separate commits after it.
- Fixed:
  1. Settings could save `UTC` as a chosen time zone before detection ran, and detection never replaces a stored
     one. The form now pre-selects the browser's time zone when nothing is stored.
  2. `errorCallbackURL: "/?error=signin_failed"` gave two `error` parameters, because Better Auth adds its own.
     It is now `/`.
  3. No loading state for pages, though `cacheComponents` needs session and settings reads inside `<Suspense>`.
     Fallbacks added for `/` and settings.
  4. Sign-out used `router.push`; Next.js then keeps signed-in pages hidden in the DOM. Now a full page load.
  5. Google button: font is now Google Sans, the "G" the current gradient version from Google's bundle, gap 10px.
  6. Control borders had 1.5:1 (light) and 1.9:1 (dark) contrast, not the 3:1 the doc claimed. Now `zinc-500`.
  7. `<main>` was defined by both layout and page; the layout owns it. Busy buttons keep keyboard focus.
  8. Links to `/app/settings` moved from T6 to T7, so production never links to a 404.
- T7 in `tasks.md`: `getSettings` also returns `timeZoneStored`, because its `UTC` default hid whether a time zone
  was stored, and the detector needs to know.
- Checked: installed Better Auth 1.7.30 source, the installed Next.js docs, Google's branding page (2026-12-22),
  computed contrast ratios. Nothing was rendered: this is a design doc.
- Not fixed, for T8: if Better Auth loses the sign-in state, it shows its own `/api/auth/error` page, not our
  landing. Setting `onAPIError.errorURL` should fix it; it is an auth setting, so not a T6 job.
- Next step: the human approves the design. Then merge, tick T5, and DeepSeek starts T6.

### 2026-12-22, Claude Opus 5.6, task 002-T4, merged
- Done: the human read the diff and said it may merge (rule 4). Ticked T4 and merged
  `feat/002-t4-tenancy-helper` into `main`. Tests, CI and docs only: no migration and no app code.
- Not done / next step: T5 (Gemini Neon) and T8 (Claude Code) can start. T6 and T7 (DeepSeek) wait for T5.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.6, task 002-T4, second review applied
- Gemini Neon reviewed `a027924..c856224`: approve with nits, no bugs, all acceptance criteria met. All applied:
  1. `checkIsolation` accepted an empty marker and then failed with a misleading leak message. It now rejects
     empty markers with the `seed()` message; test written first.
  2. The e2e cookie's domain came from Playwright's `baseURL`, the rest from `BETTER_AUTH_URL`. Both now come
     from `BETTER_AUTH_URL`.
- Not applied: nothing.
- Checks: lint, typecheck, 108 unit and integration tests and 6 e2e tests pass locally.
- Problem noticed: one Vitest run of `tenancy.integration.test.ts` failed to load the file ("Cannot read
  properties of undefined (reading 'config')"). The same command passed later; cause unknown.
- Next step: the human reads the diff (rule 4: `userId` scoping) and says it may merge. Then merge, tick T4,
  and start T8.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-22, Claude Opus 5.5, task 002-T4, implementation and self-check
- Done:
  - `src/test/auth.ts`: `createTestAuth()`, the app's `createAuth()` plus `testUtils()` with placeholder
    Google values. Also `getTestHelpers()` (Neon `test`, random secret), `createTestUsers(n)` and
    `deleteTestUsers(ids)`.
  - `src/test/tenancy.ts`: `describeIsolation(service, cases)`, built on `checkIsolation()` and
    `findMissingCases()`. User A seeds data and returns markers. B's result must contain neither A's id nor a
    marker, and A's snapshot must be unchanged. Markers must appear in A's snapshot. Every exported function
    needs a case (a type error and a failing test). How to use it: the last block of
    `tenancy.integration.test.ts`.
  - `e2e/fixtures/auth.ts`: the `signedInUser` fixture. It saves a user in the app's database and adds a
    session cookie signed with the app's `BETTER_AUTH_SECRET`, then deletes the user after the test.
    `playwright.config.ts` loads `.env.local`.
  - CI e2e job: `BETTER_AUTH_SECRET` generated and masked per run, `BETTER_AUTH_URL=http://localhost:3000`,
    placeholder Google values. No new repository secrets.
  - ARCHITECTURE.md section 9 (tenant isolation, signed-in fixture).
- Docs checked: Better Auth 1.7.30 `testUtils` in the installed source (`saveUser`, `getCookies`, cookie
  signing and naming); Playwright fixtures and `addCookies` through Context7.
- Tests added:
  - `src/test/tenancy.test.ts`: `findMissingCases`, and the case type requiring one case per function.
  - `src/test/tenancy.integration.test.ts`: scoped sample read and write pass; the same read and write without
    the `userId` filter fail, each with its own message; a case whose markers are not in A's data fails;
    one `describeIsolation` block.
  - `e2e/auth-fixture.spec.ts`: with the fixture, `/api/auth/get-session` returns the user; without it, `null`.
    No signed-in page exists until T6, so this endpoint stands in for one. 106 unit and integration tests and
    6 e2e tests pass locally.
- Manual: read-only count of `test-%@example.test` users in Neon `dev` after the local e2e run: 0.
- CI: passed on `c856224`, both jobs, so the e2e job works with the generated secret.
- Self-check (does not count as a review): the React hooks lint rule flagged Playwright's `use` callback;
  renamed to `provide`.
- Not done / next step: second review (Gemini Neon), then the human reads the diff (rule 4: `userId` scoping)
  before the merge.
  - Locally the signed-in fixture writes a short-lived user to the app's database (Neon `dev`), as the task
    says, and deletes it after the test. In CI it is the `test` branch.
  - Locally `pnpm test:e2e` cannot start its own server, because `pnpm` is not on PATH here. Start
    `corepack pnpm dev` first; Playwright reuses it.
- Decisions made: DEVLOG "The tenant-isolation check looks for leaked data, not for an empty result".
- Problems noticed outside this task:
  - Dependabot alert 1 (moderate): `esbuild` 0.18.20 via `drizzle-kit` → `@esbuild-kit/*`. It affects only the
    esbuild dev server. Needs its own task.
  - `pnpm check` calls `pnpm` inside its script, so it fails where only `corepack pnpm` works (this machine).
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`,
  `corepack pnpm test:e2e` (with `corepack pnpm dev` running locally)

### 2026-12-22, Claude Opus 5.5, task 002-T3, merged
- Done: the human read the diff and said it may merge (rule 4). Ticked T3 and merged
  `feat/002-t3-better-auth` into `main`. The production build applies migration `0001_auth_and_settings`
  (tables only) to Neon `main` through T1.
- Not done / next step: T4 and T8 (Claude Code); T5 (Gemini Neon) can start.
- Commands to verify: `corepack pnpm check`

### 2026-12-19, Claude Opus 5.5, task 002-T3, second review applied
- Gemini Neon reviewed `5e5e8b6..dbda8de`: approve with nits, pending ADR 0008 and the human's diff read. It
  found no bugs, all acceptance criteria met, and agreed with the id-token, pinning, env-split and refresh-token
  choices. All applied:
  1. ADR 0001 contradicted the foreign-key schema-import exception. Added ADR 0008 (accepted). The human chose
     the wider scope in chat: any module's table, `.references()` only, no cycles. AGENTS.md and
     ARCHITECTURE.md now match it, and ADR 0001's consequence line points to 0008.
  2. The schema comment implied `id_token` is encrypted; it now says the column is always null. `ea3c9a7`.
  3. `BETTER_AUTH_URL` accepted any URL scheme; it now accepts only http and https, with tests. `453e9f2`.
- Not applied: nothing.
- Next step: the human reads the diff (rule 4: schema, migration, auth, secrets, and AGENTS.md process rules)
  and says it may merge. Then merge, tick T3, and start T4 and T8.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-19, Claude Opus 5.5, task 002-T3, implementation and self-check
- Done: Better Auth with Google in `src/modules/auth`:
  - `createAuth()` in `service/auth.ts`: Drizzle adapter `pg`, plural, `transaction: false`; UUIDv7 ids;
    `encryptOAuthTokens`; `nextCookies()` last.
  - `getAuth()`, `getSession()` and `requireSession()` in `service/session.ts`. The instance is built lazily,
    so `next build` needs no sign-in variables.
  - The browser client and `/api/auth/[...all]`.
  - Schemas `auth/db/schema.ts` (users, sessions, accounts, verifications) and `settings/db/schema.ts`
    (`user_settings`, no service). Migration `0001_auth_and_settings` adds tables only; applied to Neon `dev`.
  - `parseAuthEnv()`/`getAuthEnv()` in `src/lib/env.ts`: secret of 32+ characters, Google values, and
    `BETTER_AUTH_URL` required except on previews.
  - `.env.example`, README, ARCHITECTURE.md (section 3a, the two scoping exceptions, the schema-import
    exception) and AGENTS.md (module list, schema-import exception).
- Docs checked: Better Auth 1.7.x through Context7, plus the installed 1.7.30 source and types. Schema columns
  compared with `auth@1.7.30 generate --adapter drizzle`. Kept the CLI's fields, plus `timestamptz`, no id
  default and unique `(provider_id, account_id)`.
- Pinned `better-auth@1.7.30`, not 1.7.31: 1.7.31 is one day old and pnpm's minimum-release-age gate holds it.
  pnpm had auto-added `minimumReleaseAgeExclude` entries; reverted, not committed. New runtime dependency:
  `better-auth` only (it brings `@better-auth/*` and `jose`). Why: ADR 0002.
- Finding from the tests: `encryptOAuthTokens` encrypts only access and refresh tokens, and the Google id token
  was stored in plaintext. Daybook never reads it, so account hooks store it as null. DEVLOG entry. Human
  agreed in chat.
- Tests added:
  - `src/lib/env.test.ts`: auth env rules.
  - `auth/service/auth.integration.test.ts`: Better Auth's real Google id-token sign-in with Google stubbed.
    It covers one user, account and session with v7 ids; a second sign-in reuses them; the access token is
    encrypted and decrypts with the secret; the id token is null; a `testUtils` session reads back; an expired
    or deleted session reads as signed out.
  - `auth/service/session.integration.test.ts`: `getSession` and `requireSession` with `next/headers` mocked.
  - 92 tests in all.
- Manual (acceptance): real Google sign-in on localhost (the human signed in). Read-only check of Neon `dev`:
  1 user, 1 account, 1 session, all ids v7, access token encrypted, id and refresh token null (Google sends no
  refresh token without offline access). A second sign-in gave 1 user, 1 account, 2 sessions.
- Self-check (does not count as a review): no other findings. Lint, typecheck and tests pass, and `next build`
  passes with every sign-in variable blank.
- Not done / next step: second review (Gemini Neon), then the human reads the diff (rule 4: schema, migration,
  auth, secrets) before the merge.
  - The refresh-token encryption path is not covered by a test: the id-token flow carries no refresh token.
    It goes through the same `setTokenUtil` as the access token.
  - `OAUTH_PROXY_SECRET` comes with T8.
- Decisions made: DEVLOG "Google id tokens are not stored" and "Sign-in variables checked apart from the
  rest". A schema may import `users` for a foreign key only (ARCHITECTURE.md section 2, AGENTS.md). The human
  agreed in chat.
- Problems noticed outside this task:
  - Accepted ADR 0001 still says a module never imports another module's `db/`. The foreign-key exception
    above needs a short new ADR, or the human's word on how to record it.
  - `neonctl` is not signed in on this machine, so the `dev` branch was taken from `.env.local` and not
    re-checked by name.
  - The Dependabot alert on `main` is unchanged.
  - `pnpm peers check` reports ESLint 10 against older eslint-plugin peers (pre-existing).
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-19, Claude Opus 5.5, task 002-T2, second review applied
- Gemini Neon reviewed `3dd4269..807d754`: no bugs, acceptance met, no rule violations; agreed with both
  first-review fixes and with what was left. Two nits, both applied:
  1. DEVLOG said Postgres stores rows in a B-tree keyed by the primary key (that is InnoDB's clustered index).
     Now: the primary key index is a B-tree pointing to rows in an unordered heap. Fixed in `25689ef`.
  2. The "Active tasks" line under Current state repeated a clause. Rewritten in this commit.
- Not applied: nothing. T2 ticked in `tasks.md`.
- Next step: merge into `main` (not a rule 4 branch), then T3 (Claude Code).
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-19, Claude Opus 5.5, task 002-T2, first review and fix
- Reviewed `3dd4269..3802d53` against T2, plan.md's UUIDv7 cases and AGENTS.md. The generator is correct: bit
  layout (48-bit ms timestamp, version 7, 12-bit counter, variant 10, 62 random bits), counter seeded with 11
  random bits, overflow moves the stored timestamp on by 1 ms and reseeds, a backwards clock keeps the stored
  timestamp; only `globalThis.crypto.getRandomValues`, no Node imports, no new dependency. Every plan.md
  UUIDv7 case has a test. Acceptance met.
- Findings, most serious first, both fixed (one commit each):
  1. DEVLOG said "a 12-bit random seed"; the seed is 11 random bits (mask `0x7ff`), which guarantees at least
     2,048 more ids per millisecond. Fixed in `60001b4`.
  2. Unclear test code: `fill(size === 2 ? 0x00 : 0x00)` (both branches equal), and the overflow test seeded
     `0xfff`, which worked only because the generator masks it to `0x7ff`. Now `fixedRandomBytes(0x00)` and
     an explicit `0x7ff` seed with a comment. Fixed in `4f1f8d6`.
- Left: a clock value outside 0 to 2^48 - 1 is not rejected (year 10889; not worth a check). The handoff says
  10 test cases; there are 11.
- Lint, typecheck and all tests pass (run as three `corepack pnpm` steps).
- Next step: second review (Gemini Neon). Not a rule 4 branch, so no human diff read is needed.

### 2026-12-19, DeepSeek v4.1 Flash 1214, task 002-T2
- Done: `src/lib/ids/uuidv7.ts` (RFC 9562 UUIDv7) exporting `uuidv7()` and
  `createUuidV7Generator({ now, randomBytes })`. Layout: 48-bit Unix millisecond timestamp, version 7, 12-bit
  counter in `rand_a`, variant `10`, 62 random bits in `rand_b`; lowercase, hyphenated. Only
  `globalThis.crypto.getRandomValues` is used (no Node imports; the default `randomBytes` wraps it lazily, so
  importing the module touches no crypto). A new millisecond seeds the counter randomly with its top bit clear
  (mask `0x7ff`); the same millisecond adds one; a counter overflow (`> 0xfff`) moves the stored timestamp on by
  1 ms and reseeds; a clock going backwards keeps the stored timestamp. No new dependency.
- Tests added: `src/lib/ids/uuidv7.test.ts` (10 cases): format/version/variant, embedded timestamp, counter
  seed top bit clear, `rand_b` bits, counter increment in the same millisecond, 10,000 ids in one millisecond
  strictly increasing, overflow moving the timestamp +1 ms and reseeding the counter, clock going backwards,
  new timestamp after the clock passes the stored one, text order equals byte order (200 ids), and the default
  `uuidv7()` on the platform clock and Web Crypto.
- Not done / next step: review of `feat/002-t2-uuidv7` (Claude Code first, then Gemini Neon). T2 is not ticked
  in `tasks.md` until merged.
- Decisions made: DEVLOG "Time-ordered UUIDv7 ids" (why time-ordered: B-tree locality, sorting without an extra
  column, offline generation in Phase 4; custom generator over a dependency or ULID).
- Problems noticed outside this task: none new. `corepack pnpm check` still fails on this machine because
  `pnpm` is not on PATH; run its three steps separately.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-19, Claude Opus 5.5, task 002-T1 closed
- Merged `feat/002-t1-production-migrations` into `main` (`e56762e`) after the human said it may merge; lint,
  typecheck and 58 tests passed on the merged result.
- Production build log (deployment of `e56762e`), in order:
  `Running "pnpm vercel-build"` → `VERCEL_ENV=production: migrating, then building` → `> pnpm db:migrate` →
  `$ drizzle-kit migrate` → `Using '@neondatabase/serverless' driver` → `applying migrations...` ending in
  `applied successfully` → `$ next build`. The build's one warning is drizzle-kit's note that this driver connects
  over a websocket; harmless. Production `/api/health` returns 200 `{"status":"ok","db":"ok"}`.
- Neon `main` now has migration `0000` (`app_meta`) applied by the deploy, not by hand.
- Next step: T3 (Claude Code, after T2 by DeepSeek); T2 and T5 can start now.
- Commands to verify: pnpm check

### 2026-12-19, Claude Opus 5.5, task 002-T1, second review applied
- Gemini Neon reviewed `538fef9..01158a4`: approve with nits. Both applied, one commit each:
  `cc1bb49` ADR 0005 (and plan.md, tasks.md, which had the same name) now say `scripts/vercel-build.mts`;
  `5e4c4b4` the runner logs the signal when a step is killed (status null, no error).
- Gemini Neon disagreed with none of the self-check. Its note that the test is wired into "tsconfig.json and
  ESLint" needs no change: `tsconfig.json` already includes `**/*.mts` and ESLint lints the whole repo.
- Not applied: nothing. Lint, typecheck and all 58 tests pass.
- Next step: the human reads the diff and says it may merge (rule 4); then merge, quote the production build log, tick T1.

### 2026-12-19, Claude Opus 5.5, task 002-T1, implementation and self-check
- Done: Neon `main` checked read-only first (SQL editor, database `daybook`, the only one): no tables at all, so
  no `app_meta` and no Drizzle migrations table; the first production build applies `0000` onto an empty
  database. Added `scripts/vercel-build.mts` (pure `shouldMigrate(env)` and `buildSteps(env)`, plus a runner
  that runs each pnpm script and stops on the first non-zero exit), the `vercel-build` script, `vercel.json`
  with `"buildCommand": "pnpm vercel-build"`, and the migrations text in ARCHITECTURE.md and README.
- Docs checked (Context7, Vercel): `vercel.json` `buildCommand` overrides the Next.js preset's build command and
  the `build` script; `VERCEL_ENV` (production, preview, development) is available at build time; Vercel installs
  devDependencies, so `drizzle-kit` is there. "Enable access to System Environment Variables" is checked on the
  project (dashboard).
- Why `.mts`: Node runs the script with built-in type stripping; as `.ts` in a package without `"type"` it
  printed MODULE_TYPELESS_PACKAGE_JSON. The test imports `./vercel-build.mjs`, which tsc and Vite map to `.mts`.
- Preview build log (deployment of `17bef4e`, this branch):
  `Running "pnpm vercel-build"` → `$ node scripts/vercel-build.mts` →
  `VERCEL_ENV=preview: building only, no migration` → `> pnpm build` → `$ next build`. No migration ran.
- Tests added: `scripts/vercel-build.test.ts` (8 cases: production migrates; preview, development,
  "Production", empty and unset do not; step order). Unit glob in `vitest.config.mts` now includes `scripts/`.
- Self-check (does not count as a review): no findings. Locally the runner fails with `spawnSync pnpm ENOENT`
  only because pnpm is not on PATH on this machine; Vercel has it.
- Not done / next step: second review (Gemini Neon); the human reads the diff (rule 4, deploy path). After the
  merge, quote the production build log showing `drizzle-kit migrate` before `next build`, then tick T1.
- Problems noticed outside this task: `pnpm check` calls `pnpm` by name, so it fails where pnpm comes only
  from corepack (run its three steps through `corepack pnpm`). Dependabot alert on `main` (see the T0 entry).
- Commands to verify: pnpm check

### 2026-12-19, Claude Opus 5.5, task 002-T0 [browser]
- Done: runbook part F (`docs/runbooks/001-cloud-setup.md`) expanded and carried out. Google Cloud project
  `daybook` (`daybook-518210`); consent screen External, Testing, scopes `openid`, `email`, `profile`; test users
  are the owner and two accounts the owner chose (addresses not in the repo). OAuth client `daybook-web` with
  exactly the two redirect URIs and no JavaScript origins. `.env.local` and Vercel env vars set as part F says;
  every Vercel secret is type Secret. Scope slug `ridzzz0alams-projects`; Git Fork Protection on (Settings →
  Security). The human signed off part F's final check.
- Billing: the project had been linked to the owner's paid billing account; with the human's yes, Claude disabled
  billing for `daybook-518210` only. No billing account was created.
- Caveat: the Preview and Production `BETTER_AUTH_SECRET` values are type Secret and cannot be read, so nobody
  checked that they differ; they were generated separately. `OAUTH_PROXY_SECRET` is one entry for both, so it matches.
- Tests added: none (dashboard task, no code).
- Not done / next step: T1 (Claude Code), branch `feat/002-t1-production-migrations`.
- Decisions made: extra test users allowed when the owner chooses them (runbook part F).
- Problems noticed outside this task: GitHub reports 1 moderate Dependabot alert on `main`
  (repo Security → Dependabot alert 1). Not looked into; needs its own task.
- Commands to verify: none (no code change).

### 2026-12-19, Claude Opus 5.5, spec 002 approved
- The human approved spec 002, the six choices listed in the entry below, and ADRs 0005 to 0007, after three
  fixes, all applied: `src/proxy.ts` never redirects `/` (a stale cookie would loop with `requireSession()`;
  `src/app/page.tsx` checks the session on the server instead, plus a spec criterion and a T6 test for it);
  production `trustedOrigins` drop `http://localhost:3000`; personal access tokens are Phase 7.
- ADRs 0005 to 0007 accepted; spec and plan approved. T1 and T8 no longer mark their ADR accepted.
- Next step: T0 and T1 (Claude Code).

### 2026-12-19, Claude Opus 5.5, spec 002 drafted (Phase 1)
- Done: `docs/specs/002-auth/` spec, plan and tasks (T0 to T8), and ADRs 0005 (production migrations in the
  Vercel production build), 0006 (preview sign-in through oAuthProxy) and 0007 (Neon HTTP for Phase 1, driver
  switch in Phase 2), all proposed. Decisions follow the human's instructions of today; Better Auth (oAuthProxy,
  `trustedOrigins`, dynamic `baseURL`, `encryptOAuthTokens`, `testUtils`, Next.js setup), drizzle-kit (schema
  array) and Vercel (system env vars) checked in current docs through Context7.
- Choices made while writing, for the human to confirm: oAuthProxy only on production and previews, not local;
  settings rows created lazily by the first write, so no sign-in hook; `week_start` limited to Sunday, Monday or
  Saturday; UUIDv7 is a DeepSeek task (T2); signed-in routes are `/app` and `/app/settings`; `contracts/`
  unchanged because `/api/auth/*` is Better Auth's internal web flow.
- Tests added: none (docs only).
- Not done / next step: human approval. On approval: ADRs 0005 to 0007 become accepted, spec and plan status
  approved, then T0, T1, T2 and T5 start.
- Problems noticed outside this task: none new.
- Commands to verify: none (docs only).

### 2026-12-19, Claude Opus 5.5, task 001-T8, second review applied
- Gemini Neon reviewed `5865b2a..f954518`: approve with nits. All suggestions applied, one commit each:
  Windows PowerShell form of the health check (`curl.exe`); `pnpm test:e2e` also needs `pnpm` on PATH;
  three wording nits (e2e database, Vercel env covers Preview too, env "missing or invalid").
- Gemini Neon disagreed with my finding 4 and was right: the owner's session end ticks `tasks.md`
  (WORKFLOW.md "Session end"; T5 and T6 did the same). Reverted the untick, so T8 is ticked.
- Not applied: nothing. The 101-character subject of `25268e8` stays, as pushed history is not rewritten.
- Next step: merge into `main`, then Phase 0 is done.

### 2026-12-19, Claude Opus 5.5, task 001-T8, first review and fix
- Checked every README claim against the code and config, and followed the setup steps from a fresh clone of
  the branch (with a copy of `.env.local`): `pnpm install`, `pnpm db:migrate` (no-op on `dev`), `pnpm dev`,
  then `/api/health` 200 `{"status":"ok","db":"ok"}` and `/` 200. Without `.env.local` the server stops with
  "DATABASE_URL is missing. See .env.example." as the README says. Acceptance met.
- Findings, most serious first, all fixed (one commit each):
  1. Wrong: said `pnpm test:e2e` runs integration tests and needs `TEST_DATABASE_URL`, and that tests must
     never use `dev`. Locally e2e drives the app on `DATABASE_URL` (`dev`); in CI the app runs on `test`.
  2. Invented: said production migrations are "applied separately". No such step exists; deferred since
     T4. README now says it is not set up yet.
  3. Unclear: "a Neon database, or a Postgres URL for a Neon branch". A fresh clone needs its own Neon
     project with `dev` and `test` branches; plain Postgres fails (Neon HTTP driver). Named `main` for
     production, as `.env.example` does. Dropped the "(6 steps)" heading count.
  4. T8 was ticked in `tasks.md` before review; unticked until the merge.
- Left: nothing.
- Problems noticed outside this task: how migrations reach the production Neon branch is still undecided
  (T4 deferred it to T6/T7 and no handoff records it since); it needs a task before Phase 1 adds tables.
- Next step: second review by Gemini Neon.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test` (50 pass)

### 2026-12-19, DeepSeek v4.1 Flash 1214, task 001-T8
- Done: rewrote `README.md`: overview with production URL and stack, requirements (Node 24 from `.nvmrc`, pnpm 11
  via Corepack), setup in 6 steps from clone to the `/api/health` check, tables for environment variables and
  scripts, CI and deploy notes, and links to every project doc. Removed the "Setup instructions arrive with T8"
  placeholder.
- Tests added: none (docs only). `lint`, `typecheck` and `test` (50) pass. `corepack pnpm check` itself fails on
  this machine because it calls `pnpm`, which is not on PATH; README tells the reader to run `corepack enable`.
- Not done / next step: review of `docs/001-t8-readme` (Claude Code first, then Gemini Neon).
- Decisions made (link DEVLOG or ADR): none.
- Problems noticed outside this task: none new.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-18, Claude Opus 5.5, task 001-T7 (closing)
- Done: merged `feat/001-t7-deploy-observability` into `main` (4f4c598) after Gemini Neon's second review
  (approve with nits, all applied); CI green on the reviewed head. Production redeployed (Node 24).
- Production error test (runbook E.2), with the human's one-time OK: `ERROR_TEST_ENABLED=true` added in Vercel
  (Production only), redeployed, both buttons clicked; then the variable was **deleted** and production
  redeployed. Checked after: `/debug/error-test` 404, `POST /api/debug/error-test` 404, `/api/health` 200.
- Server error: arrived in Better Stack ("Daybook test error from the server", environment production).
- Browser error: in the human's Chrome the envelope POST failed with `net::ERR_BLOCKED_BY_CLIENT` (a content
  blocker). Re-tested in the repo's Playwright Chromium, which has no extensions: an uncaught error on `/`
  sent an envelope (200) and "Daybook test error from the browser" arrived (environment production). ADR 0004
  fallback not needed.
- Acceptance: all met. T7 ticked in `tasks.md`.
- Decisions made: DEVLOG "Browser errors that a blocker hid". The same-origin `tunnel` route for users with
  blockers is deferred to Phase 10 (`docs/PLAN.md`), as the human decided.
- Problems noticed outside this task: runbook E.2 should say to test the browser error in a browser with no
  extensions, and part E could re-check the Vercel Framework Preset; not changed here. Dependabot alert #1
  (esbuild via drizzle-kit, dev-only) still open.
- Not done / next step: T8, README (Owner: DeepSeek).
- Commands to verify: `curl -i https://daybook-nu-amber.vercel.app/api/health`,
  `curl -i -X POST https://daybook-nu-amber.vercel.app/api/debug/error-test` (404)

### 2026-12-18, Claude Opus 5.5, task 001-T7 (Vercel deploys, error tracking, uptime), self-check
- Done: `@sentry/nextjs@11.28.0` (pinned; needed to send errors in the Sentry protocol that Better Stack
  accepts, ADR 0004). Server init in `src/instrumentation.ts` after env validation, plus `onRequestError`;
  browser init in `src/instrumentation-client.ts`; `src/app/global-error.tsx`; shared options in
  `src/lib/observability.ts` (errors only, disabled without a DSN, `environment` from `VERCEL_ENV`,
  `sendDefaultPii: false`). Optional `SENTRY_DSN` in `src/lib/env.ts`. No `withSentryConfig` (its
  source-map upload and tunnel target Sentry, not Better Stack).
- Error test (as the human specified): server-only flag `ERROR_TEST_ENABLED` (exactly `"true"`), read per
  request. `src/proxy.ts` answers 404 for `/debug/*` and `/api/debug/*` while it is off; the route
  (`POST /api/debug/error-test`) and the page (`/debug/error-test`) check it again. Documented in
  `.env.example`.
- [browser] Vercel: previews build for every pushed branch, production builds from `main`. Found and fixed
  (the human clicked Save): Framework Preset was "Other", so production served `404 NOT_FOUND` for every
  path; now Next.js. Node.js Version was 26.x; now 24.x to match `.nvmrc` and CI (applies from the next
  deploy). Vercel env has `DATABASE_URL`, `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` for Preview and
  Production, and system env vars are exposed.
- [browser] Runbook part E.1: Better Stack uptime monitor on `https://daybook-nu-amber.vercel.app/api/health`
  ("URL becomes unavailable", every 3 minutes, e-mail to the primary responder). Up on the first check.
- Acceptance so far: production `/api/health` returns 200 `{"status":"ok","db":"ok"}`; uptime monitor green.
  **Not yet:** the server and browser test errors in production (runbook E.2). They run after the merge,
  with `ERROR_TEST_ENABLED=true` set in Vercel production only for the test (the human's one-time OK) and
  removed straight after; results go in the closing handoff.
- Tests added: unit tests for the env DSN, observability options, the flag, the proxy, the route and the
  page controls; `e2e/error-test.spec.ts` (both endpoints 404 with the flag off). `lint`, `typecheck`, `test` (50) pass.
- Self-check (does not count as a review): no findings beyond the above.
- Gemini Neon's second review (approve with nits), all applied: restored a 001-T2 handoff line that a
  `sed` in `0da4035` changed by mistake; dropped the resolved Vercel blocker from the checkpoint; the
  error-test `role="status"` region is now mounted from the start; a failed server request is caught
  (`request-server-error.ts`, unit-tested) so it is not reported as a browser error; the proxy's 404 sends
  `Cache-Control: no-store` (tested). Not rewritten: the long subject of `0da4035` (pushed history).
- Not done / next step: Gemini Neon's second review of `feat/001-t7-deploy-observability`; apply it; merge;
  run the production error test; close T7 on a small `docs/` branch. Then T8 (README, DeepSeek).
- Decisions made: DEVLOG "Error tracking on Better Stack, and a deploy that served 404 for everything".
- Problems noticed outside this task: runbook part C sets the framework but nothing re-checks it after the
  app exists; worth one line in part E later. Dependabot alert #1 (esbuild via drizzle-kit, dev-only) still
  open. Better Stack's Incidents list showed 1 incident from before this monitor existed; not looked into.
- Commands to verify: `curl -i https://daybook-nu-amber.vercel.app/api/health`,
  `curl -i https://daybook-nu-amber.vercel.app/debug/error-test` (404 while the flag is off), `corepack pnpm check`

### 2026-12-18, Claude Opus 5.5, task 001-T6 (CI)
- Done: merged T5 into `main` after Gemini Neon's review was applied. `.github/workflows/ci.yml` runs on every
  push (any branch, `main` included) and on manual dispatch: job `check` (lint, typecheck, `pnpm test` with
  the `TEST_DATABASE_URL` secret) and job `e2e` (Playwright against `pnpm build && pnpm start`, with
  `DATABASE_URL` set to the same Neon `test` branch; uploads the report on failure). Actions are pinned to
  commit SHAs (checkout v7.0.1, setup-node v7.2.0, pnpm/action-setup v6.1.1, upload-artifact v7.0.2); Node
  from `.nvmrc`, pnpm from `packageManager`; read-only token; older runs on the same branch are cancelled,
  except on `main`. `playwright.config.ts` uses the production build when `CI` is set.
- Tests added: `e2e/health.spec.ts` (`/api/health` → 200, `no-store`, `{"status":"ok","db":"ok"}`), which
  closes the gap noted in T5. Locally: `lint`, `typecheck`, `test` (28) and `test:e2e` (2) pass.
- Acceptance: run 50391637642 on this branch is green (both jobs, under a minute). A throwaway branch
  `chore/ci-red-check` with `expect(1).toBe(2)` turned `check` red (e2e stayed green); branch deleted.
- Gemini Neon's second review (approve with nits) applied: `e2e` now `needs: check`, so it runs after the
  integration setup has migrated the `test` branch it reads, is skipped when `check` fails, and no longer
  races `check` to save the pnpm cache (costs about a minute of wall time). Not applied: moving `pnpm build`
  out of Playwright's `webServer` into its own CI step; with one small app the single command is simpler,
  revisit when builds get slow. The human read the diff and said it may merge (rule 4).
- Not done / next step: none; Claude Code merges. Next: T7 (Claude Code: Vercel deploys, Sentry SDK, uptime;
  runbook part E in Chrome).
- Decisions made: DEVLOG "CI without pull requests". **No required status checks on `main`** (the T0 handoff
  planned them "after T6"): with no pull requests, the merge commit is made locally, so a required check
  could never pass on it before the push and every push to `main` would be refused. The merging agent runs the
  checks on the merged result instead (review rule 6), and CI runs on `main` after each push.
- Problems noticed outside this task: concurrent CI runs share the Neon `test` branch; two runs migrating at
  the same moment could collide (spec 001 stretch goal: a Neon branch per CI run). This machine was missing
  the Chromium build for the installed Playwright; fixed with `pnpm exec playwright install chromium`.
  First CI run warned that both jobs raced to save the pnpm cache (harmless).
- Commands to verify: `gh run list --branch feat/001-t6-ci`, `corepack pnpm test:e2e` (with a dev server
  running, since `pnpm` is not on PATH here)

### 2026-12-18, Claude Opus 5.5, task 001-T5 (health check route)
- Done: merged T4 into `main` after the human's OK. Took T5 over from DeepSeek at the human's request
  (`tasks.md` records it). `GET /api/health` (`src/app/api/health/route.ts`) returns `200
  {"status":"ok","db":"ok"}` or `503 {"status":"error","db":"unreachable"}`, always with `Cache-Control:
  no-store`. The logic lives in `src/lib/health.ts`: `select 1` raced against a 3 s timer; a throw, rejection
  or timeout counts as unreachable and logs one line with the error message only. The route calls
  `connection()` so Cache Components never prerenders it (checked against the bundled Next 16 docs).
- Tests added: `src/lib/health.test.ts` (7 unit cases: ok, reject, sync throw, timeout, 200/503 bodies,
  no-store); `src/app/api/health/route.integration.test.ts` (route against the Neon `test` branch → 200, and an
  unreachable `.invalid` host → 503; `connection()` is stubbed because it needs a live request). `lint`,
  `typecheck`, `test` (27 tests) and `build` pass; `build` lists `/api/health` as dynamic. Against `next
  start`: 200 with the `dev` database, 503 in 3.08 s with an unreachable `DATABASE_URL`.
- Gemini Neon's second review (approve with nits) applied: the ping result is mapped to `"ok"` before the race,
  so a ping resolving to the string `"timeout"` no longer reads as a timeout (new test); the unit tests stub
  `console.error` and assert the exact log line (28 tests now).
- Not done / next step: none; Claude Code merges under review rule 6 (not a rule 4 branch). Next: T6 (CI).
- Decisions made: DEVLOG "A health check that never hangs and is never cached". No e2e test for the route: it
  would need a real `DATABASE_URL` in CI next to `TEST_DATABASE_URL`; T6 decides how CI provides a database.
- Problems noticed outside this task: Dependabot alert #1 (medium): `esbuild@0.18.20`, pulled in by T4's
  `drizzle-kit@0.31.11` through `@esbuild-kit/esm-loader`. The advisory is about esbuild's dev `serve` mode,
  which drizzle-kit does not use, and it is a dev-only dependency. Possible fix as its own chore: a pnpm
  override to `esbuild@>=0.25.0` for that path, or wait for drizzle-kit to drop `@esbuild-kit`.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`,
  `corepack pnpm build && corepack pnpm start`, then `curl -i http://localhost:3000/api/health`

### 2026-12-18, Claude Opus 5.5, task 001-T4 (Drizzle + Neon + first migration)
- Done: pinned `drizzle-orm@0.45.4`, `@neondatabase/serverless@1.2.2`, `drizzle-kit@0.31.11` (stable, not the
  1.0 RC; see DEVLOG). `src/lib/db/` holds `client.ts` (`getDb()`, Neon HTTP driver), `schema.ts` (`app_meta`)
  and `app-meta.ts`; `drizzle.config.ts`; scripts `db:generate`, `db:migrate`, `test:unit`; migration
  `drizzle/0000_init_app_meta.sql`. Applied to Neon `dev`: a second `db:migrate` was a no-op (1 migration
  recorded). Vitest now has `unit` and `integration` projects; only `integration` needs `TEST_DATABASE_URL`
  and migrates the Neon `test` branch first. `pnpm-workspace.yaml` denies `esbuild`'s build script (pnpm 11
  blocks unlisted ones; its binaries come from `@esbuild/*`). The human created `.env.local`.
- Gemini Neon's second review (changes requested) applied: unit tests no longer need a database; 
  `TEST_DATABASE_URL` is Zod-validated and refused when it is the `DATABASE_URL` branch (direct or pooled);
  deterministic `updated_at` test; cleanup skipped when empty; DEVLOG corrected (drizzle-kit migrates in a
  transaction). Not applied: making `db:generate` work without `DATABASE_URL` (a clear early failure beats a
  vaguer one at migrate time; `.env.local` is part of setup anyway).
- Tests added: `src/lib/db/app-meta.integration.test.ts` (write/read, upsert bumps `updated_at`, missing key),
  `src/test/test-database.test.ts` (5 cases). `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (18 tests).
- Not done / next step: none. The human read the diff and said it may merge (review rule 4); Claude Code
  merges it (review rule 6). Next: T5 (DeepSeek, health route) and T6 (Claude Code, CI).
- Decisions made: DEVLOG "Connecting Drizzle to Neon". `app_meta` is the one table without `user_id`
  (ARCHITECTURE.md section 3). Production (`main`) Neon branch is not migrated yet: decide in T6/T7.
- Problems noticed outside this task: `pnpm` is not on this machine's PATH; run scripts with `corepack pnpm`.
  `pnpm check` itself calls `pnpm`, so run lint, typecheck and test separately here.
- Commands to verify: `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`

### 2026-12-18, Claude Opus 5.5, process (no pull requests; branches merge directly into `main`)
- Done: at the human's request, this repo no longer uses pull requests. Task branches are reviewed as git
  branches (`git diff origin/main...origin/<branch>`) and Claude Code merges them into `main` with
  `git merge --no-ff` once WORKFLOW.md review rule 6 is met; review notes go in STATUS.md handoff entries on
  the branch. Removed every PR rule, PR-description rule, CodeRabbit rule and `gh pr` command from AGENTS.md,
  WORKFLOW.md, PLAN.md, spec 001 (spec, plan, tasks: CI and previews now run on branch pushes and `main`),
  runbook 001, progress README, ARCHITECTURE.md and `.gemini/settings.json`. GitHub branch protection on
  `main` no longer requires a pull request; force-push and deletion stay blocked, admins included.
  Closed PR #7 (its "Claude Code merges" rules are folded in here) and PR #6 unmerged, then merged
  `feat/001-t2-env-config` (T2, both reviews done and applied) and this branch directly, and deleted the
  remote branches.
- Not done / next step: T4, Drizzle + Neon + first migration (Claude Code).
- Decisions made: kept task branches, both reviews and the human's sign-off for high-risk branches (rule 4);
  only the PR layer is gone. Vercel still builds a preview for every pushed branch. CodeRabbit stays installed
  on GitHub but only reviews PRs, so it no longer runs; uninstalling it is the human's call.
- Problems noticed outside this task: none new.
- Commands to verify: `gh api repos/Ridzzz0Alam/daybook/branches/main/protection`, `pnpm check`

### 2026-12-18, Claude Opus 5.5, second review of 001-T2 applied (PR #6)
- Done: applied Gemini Neon's second review (approve with nits): moved the handoff entries below the
  template; added a `postgres://` test and made the `getEnv` test check the exact "DATABASE_URL is missing"
  message; posted the first-review note on the PR (rule 1, missed before); used Gemini's rewritten PR
  description (PowerShell and macOS/Linux commands, full error text).
- Not done / next step: merge PR #6 under review rule 6 (no new second review: these commits only apply
  Gemini's suggestions); then T4 (Claude Code).
- Problems noticed outside this task: none new.
- Commands to verify: `pnpm check`

### 2026-12-18, Claude Opus 5.5, first review of 001-T2 (PR #6)
- Fixed: the app did not fail fast (nothing called `getEnv()`), so added `src/instrumentation.ts`, whose
  `register()` validates the env once at Node.js server start (checked against the bundled Next 16 docs), with
  tests; clearer messages ("DATABASE_URL is missing", empty counts as missing); ESLint now ignores the local
  `.github/modernize/` folder, so `pnpm check` has no warnings. Verified by starting `next dev` without
  `DATABASE_URL` (refuses to start) and `pnpm test:e2e` (passes).
- Next step: Gemini Neon second review, then the human merges; then T4 (Claude Code).

### 2026-12-18, DeepSeek v4.1 Flash 1214, task 001-T2
- Done: added `src/lib/env.ts` with a Zod schema (`DATABASE_URL` required, must be a `postgres://` or
  `postgresql://` URL); `parseEnv(source)` validates a given env object and throws a clear error naming the
  bad/missing variable, `getEnv()` validates `process.env` once and caches it. Added `zod@4.6.7` as a runtime
  dependency (specified in the plan). Deleted the T3 placeholders `src/lib/smoke.ts` and `src/lib/smoke.test.ts`.
  `.env.example` already listed `DATABASE_URL`, so unchanged.
- Tests added: `src/lib/env.test.ts` (valid env, missing `DATABASE_URL`, non-Postgres URL, `getEnv` throws when
  missing and caches). `pnpm check` passes.
- Not done / next step: T4 (Drizzle + Neon + first migration, Claude Code). T2 changes are ready for review.
- Decisions made: validation is lazy via `getEnv()` rather than throwing at import, so unit tests and modules
  that do not need the env do not fail when `DATABASE_URL` is unset; app code calls `getEnv()` at startup/use.
- Problems noticed outside this task: `pnpm lint` still reports the 4 pre-existing warnings in the untracked
  `.github/modernize/.runtime/agent-hooks/` folder.
- Commands to verify: `pnpm check`

### 2026-12-18, Claude Opus 5.5, process (readable PR descriptions)
- Done: confirmed PR #3 merged (`327a100`). At the human's request, PR descriptions are now written for a
  human reader: four plain headings (What this changes, Why, How to check it, Worth knowing) set as a rule in
  AGENTS.md (Git). At the human's request the PR template file and its checklist and reviewer lines were then
  removed; and Gemini Neon's second-review prompt now checks the description and proposes a
  rewrite when it is hard to follow. Rewrote PR #3's description in the new style.
- Not done / next step: human merges this PR; then T2 (DeepSeek).
- Decisions made: the author writes the description (knows the change best); Gemini only proposes rewrites,
  since it does not post on GitHub.
- Gemini Neon's second review of PR #3 (done after merge, findings applied here): fixed the failing
  `gh pr view --comments` in its prompt (GitHub's Projects-classic error) and added `git fetch`; made resuming
  work when checkpoints live on a task branch; replaced `git add -A` in checkpoint commits with named files;
  stopped checkpointing reviews in progress files (Gemini cannot commit); added the idle reset to the Session
  end prompt; three wording nits. Not applied: changing "review rule 8" in an older handoff entry, since the
  log records what was true then.
- Problems noticed outside this task: the `.github/modernize/` lint warnings question is still open.

### 2026-12-18, Claude Opus 5.5, process (team roles changed)
- Done: at the human's request, Gemini Neon no longer writes code: it writes UI design docs
  (`docs/specs/NNN-*/ui.md`) and second-reviews every task. Claude Code and DeepSeek write the code. New review
  flow for every task: Claude Code reviews and pushes fixes, Gemini Neon reviews the result and suggests changes,
  Claude Code applies them, the human merges. Updated AGENTS.md, WORKFLOW.md (roles, assignment, review rules,
  two review prompts), PLAN.md (team by phase), spec 001 tasks (T4, T6, T7 now owned by Claude Code), the tasks
  template, the PR template, progress files and README. `.gemini/settings.json` now limits Gemini CLI with a
  `tools.core` allowlist: read/search tools, confirmed file writes, read-only `git`/`gh` commands.
- Not done / next step: human merges PR #3; then T2 (DeepSeek).
- Decisions made: the reviewer now fixes findings itself instead of returning them to the author (faster with
  a mid-level author, and Gemini's second pass checks the fixes). A Claude Code check of its own task is not a
  review; Gemini is the independent reviewer there, and the human reads the diff of high-risk ones. Gemini's
  limits sit in `tools.core` because Gemini CLI's project-level policy files are documented as not working yet.
- Problems noticed outside this task: the `.github/modernize/` lint warnings question is still open.

### 2026-12-18, Claude Opus 5.5, post-merge review of PR #4 (001-T3) + process
- Done: PR #4 (T3) was merged before review (PR #3 was meant). Reviewed it on `main` afterwards: authorship
  clean, `pnpm check` and `pnpm test:e2e` pass, configs match the spec. No blocking findings. Follow-ups
  folded into tasks: T2 deletes `src/lib/smoke.ts` and its test once real tests exist (code that exists only
  for a test is dead code); T6 runs e2e against a production build, not `pnpm dev`. Merged `main` into PR #3
  and resolved this file. Recorded the human's decision to keep CodeRabbit as an advisory reviewer
  (WORKFLOW.md review rule 8, AGENTS.md Git rule against its "Commit suggestion" button).
- Not done / next step: human merges PR #3; then T2 (DeepSeek).
- Decisions made: CodeRabbit is advisory only and never counts as a required review. Its suggestions are
  applied by hand, because GitHub's "Commit suggestion" adds a `Co-authored-by` trailer for the bot.
- Problems noticed outside this task: an untracked local folder `.github/modernize/.runtime/agent-hooks/`
  (from an editor extension, not in git) makes `pnpm lint` print 4 warnings; asked the human.

### 2026-12-18, Gemini Neon, task 001-T3
- Done: installed `vitest@5.1.2` (unit/integration test runner) and `@playwright/test@1.66.0` (e2e test runner,
  Chromium browser installed locally). Configured `vitest.config.mts` (`environment: "node"`, `include: ["src/**/*.test.ts", "src/**/*.test.tsx"]`,
  `exclude: ["node_modules", ".next", "e2e/**"]`, `@` alias to `./src` via Vite's built-in `resolve.alias` so no extra
  plugin dependency was needed). Configured `playwright.config.ts` (`testDir: "./e2e"`, Chromium project, `webServer`
  running `pnpm dev` on `http://localhost:3000` with `reuseExistingServer: !process.env.CI`). Added `typecheck`
  (`next typegen && tsc --noEmit`), `test` (`vitest run`), `test:e2e` (`playwright test`), and `check`
  (`pnpm lint && pnpm typecheck && pnpm test`) scripts to `package.json`. Updated `.gitignore` and `eslint.config.mjs`
  to ignore Playwright reports, `test-results`, and `coverage`.
- Tests added: `src/lib/smoke.test.ts` (with `src/lib/smoke.ts`) verifying `@/*` path alias resolution and assertions
  in Vitest; `e2e/home.spec.ts` verifying `/` returns HTTP 200 and renders the `<h1>` heading in Playwright.
- Not done / next step: T2 (DeepSeek) follows after this PR merges.
- Decisions made (link DEVLOG or ADR): used `vitest.config.mts` to avoid Vite's CommonJS config-loader warning;
  used Vite's built-in `resolve.alias` for `@/*` instead of adding `vite-tsconfig-paths`; scoped Playwright to Chromium
  for a lean setup; kept `src/**/*.test.ts(x)` colocated next to code and `e2e/*.spec.ts` separated.
- Problems noticed outside this task: `pnpm lint` reports 4 `@typescript-eslint/no-unused-vars` warnings in
  `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs` (pre-existing, outside T3); `pnpm add`
  printed a peer-dependency warning (`pnpm peers check`). Left both untouched.
- Commands to verify: `pnpm check`, `pnpm test:e2e`

### 2026-12-18, Claude Opus 5.5, process (progress checkpoints + task order)
- Done: reviewed PR #2 (001-T1): requested changes (broken pnpm 11.13.0 pin failed the Vercel deploy;
  `next dev` rewrote AGENTS.md), then approved after fixes. Added `docs/progress/` with one checkpoint file per
  agent plus rules, template and idle state; wired it into AGENTS.md, WORKFLOW.md (Checkpoint and Resume
  prompts) and README. Reordered spec 001: T3 before T2, since T2's unit tests need Vitest and both touch
  `package.json`. Added a pointer to Next.js's bundled docs in AGENTS.md (replaces the block `next dev` used
  to write, now disabled by `agentRules: false`).
- Not done / next step: T3 (Gemini Neon), then T2 (DeepSeek).
- Decisions made: progress files are committed on the task branch (survive a lost machine state and are
  visible to reviewers), one per agent (no conflicts between parallel agents), reset to idle when the task
  merges (no stale checkpoints on `main`).
- Problems noticed outside this task: CodeRabbit is installed on the repo; it is not part of the review
  workflow (asked the human).

### 2026-12-18, DeepSeek v4.1 Flash 1214, task 001-T1
- Done: scaffolded the Next.js app with `create-next-app@16.5.3` in a temp folder and copied the generated
  files in: Next 16.5.3, React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.3, ESLint 10.17.0, App Router, `src/`,
  import alias `@/*`. Added `.nvmrc` (24); merged `.gitignore` keeping existing lines and
  `!.env.example`; kept existing README.md, AGENTS.md, CLAUDE.md, docs/, contracts/, .github/, .gemini/
  untouched. Ran `pnpm install --frozen-lockfile`, `pnpm lint` (passes) and `pnpm dev` (served the default
  page, HTTP 200 at http://localhost:3000, title "Create Next App"). Renamed package to `daybook`.
  Review fixes (PR #2): bumped `packageManager` to `pnpm@11.29.1` (11.13.0 deprecated; Vercel install failed)
  and refreshed the lockfile; added `agentRules: false` and `experimental.agentUpgrade: false` in
  `next.config.ts` and removed the placeholder comment; bumped `@types/node` to `^24` to match `.nvmrc`;
  noted the required T3 typecheck script in `tasks.md`. Re-ran `pnpm dev` and confirmed via `git status`
  that AGENTS.md is unchanged; `pnpm lint`, `pnpm build` and `next typegen && tsc --noEmit` all pass.
- Tests added: none (no logic yet, as the task says).
- Not done / next step: T2 (DeepSeek) and T3 (Gemini Neon) can run in parallel. `pnpm check` does not exist
  yet; T3 adds it.
- Decisions made: Node 24 pinned instead of Active LTS 26 so local, CI and Vercel run the same version
  (tech lead call). Upgrade to 26 later as a separate chore once Vercel supports it. See DEVLOG.
- Problems noticed outside this task: `create-next-app` generated `pnpm-workspace.yaml` with
  `allowBuilds: {sharp: false, unrs-resolver: false}` and enabled `cacheComponents` and `partialPrefetching`
  by default in `next.config.ts`; kept as generated.
- Commands to verify: `pnpm lint`, `pnpm build`, `pnpm exec next typegen && pnpm exec tsc --noEmit`,
  `pnpm dev` (http://localhost:3000)

### 2026-12-18, Claude Opus 5.5, task 001-T0 [browser]
- Done: runbook 001 parts A to D. GitHub: repo pushed, `main` protected (PR required, admins included, no
  force-push or deletion, 0 approvals since a solo owner cannot approve own PRs), Dependabot alerts, secret
  scanning and push protection on. Neon: project `daybook` in Frankfurt with `dev` and `test` branches; `dev`
  URL in `.env.local`, `test` URL in GitHub secret `TEST_DATABASE_URL`. Vercel: project linked to the repo,
  production from `main`, `DATABASE_URL` (production -> Neon `main`, preview -> `dev`), `SENTRY_DSN`,
  `NEXT_PUBLIC_SENTRY_DSN`, function region `fra1`. Better Stack: error app and log source `daybook`.
  Added `.env.example`. No secret appeared in chat; the human pasted the DSN.
- Tests added: none (no code). Runbook final check passed.
- Not done / next step: T1 (DeepSeek). Better Stack logs token is left for Phase 10. Branch protection was
  verified through the API, not with a rejected test push. Required status checks are added after T6.
- Decisions made: Better Stack data region stays US (other regions are paid). Connection strings are the direct
  (non-pooled) Neon URLs; T4 decides whether the app needs the pooled one too. Vercel's Neon integration
  (per-PR database branches) not installed; revisit as the spec 001 stretch goal, with the human's approval.
- Problems noticed outside this task: none new.
- Commands to verify: `gh secret list`, `vercel env ls`, `neonctl branches list --project-id autumn-block-89987902`

### 2026-12-18, Claude Opus 5.5, planning (team roles + rename)
- Done: renamed this repo from `daybook-server` to `daybook` (PLAN.md, runbook 001). Defined the team: Claude Code
  as tech lead and main reviewer, Gemini Neon as senior dev and part-time second reviewer, DeepSeek as mid dev.
  Added "Team and roles" with assignment and review rules to WORKFLOW.md, "Team by phase" to PLAN.md, a Team
  section to AGENTS.md, Owner/Reviewers on every spec 001 task and in the tasks template, and reviewer lines in
  the PR template.
- Not done / next step: run T0 with `claude --chrome`. Deferred to the end at the human's request:
  ARCHITECTURE.md open question 4 still mentions React Native, which conflicts with the native-app plan in PLAN.md.
- Problems noticed outside this task: PLAN.md heading "## This repo" is merged with the paragraph after it.

### 2026-12-17, Claude Opus 5.5, planning (rename + native plans)
- Done: renamed project to Daybook (repo `daybook-server`); added `contracts/` (API outline, sync protocol,
  native sign-in, test-vector format with verified examples); added the multi-repo roadmap and gate to PLAN.md;
  created plan folders for `daybook-desktop`, `daybook-android`, `daybook-ios`.
- Next step: unchanged, run T0 with `claude --chrome`.

### 2026-12-17, Claude Opus 5.5, planning (update)
- Done: accounts confirmed; switched error tracking to Better Stack with the Sentry SDK (ADR 0004, Datadog
  rejected); added runbook 001 for browser-based setup with Claude Code + Chrome; added task T0.
- Not done / next step: run T0 with `claude --chrome`, then any agent starts T1.

### 2026-12-17, Claude Opus 5.5, planning
- Done: created project docs (AGENTS.md, CLAUDE.md, PLAN.md, ARCHITECTURE.md, WORKFLOW.md, ADRs 0001-0003, spec 001).
- Decisions made: ADR 0001 (modular monolith), ADR 0002 (stack), ADR 0003 (local-first sync, proposed).
