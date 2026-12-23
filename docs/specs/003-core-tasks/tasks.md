# 003: Core tasks, tasks

Each task is finishable in one agent session. Tick when merged.

Order of work: (T0, T1 in parallel) → T2 → T3 → T4 → T5 → T6 → T7 → T8 → (T9, T10, T11 in parallel) → T11a → T11b → T12.
T0 part A must be merged before T5, and part B before T8.

Unless a task says otherwise: **Owner** is Claude Code, **Reviewers** are Claude Code (self-check), then Gemini Neon.
Every new service function gets a case in `describeIsolation` and a test that another user's id gives `not_found`.

- [x] **T0: UI design**
  - Owner: Gemini Neon (`ui.md` only, no code)
  - Reviewers: Claude Code, then the human approves the design
  - Do: write `ui.md` in two parts.
    A: design tokens for light and dark; app shell with sidebar (lists, folders, Inbox); list view with quick add,
    subtasks, "Completed" and drag states; task detail; confirmations, undo and error messages.
    B: trash, tags, search and board.
    Cover 360px to desktop, empty, loading and error states, keyboard use, and screen reader text for a move.
  - Acceptance: every UI criterion in spec.md has a screen or state; text contrast meets WCAG AA; routes are confirmed or
    the plan is changed first.
  - Test: none (doc).
  - Depends on: spec and plan approved.

- [x] **T1: Pooled connections and transactions**
  - Reviewers: also the human reads the diff (rule 4: Better Auth's adapter setting)
  - Do: check that Fluid compute is on for the Vercel project. On a preview, measure cold and warm times for the current
    HTTP client, `pg` with `attachDatabasePool`, and the WebSocket pool. Record the numbers in ADR 0009 and settle it.
    Then switch `getDb()`, the test setup and the health check, and set Better Auth to `transaction: true`. Remove the
    measuring code before the merge.
  - Acceptance: a transaction that throws leaves nothing behind; the health check still answers 503 in time when the
    database is unreachable; sign-in still works on a preview and, after the merge, on production.
  - Test: integration tests for rollback, and for a sign-in that fails to save the Google account leaving no user row
    (the session is outside Better Auth's transaction, ADR 0009); existing tests pass.
  - Depends on: plan approved.

- [x] **T2: Tables for lists, tasks and tags**
  - Reviewers: also the human reads the diff (rule 4: migrations)
  - Do: the two migrations and the schema files from plan.md, "Data changes". Migrate Neon `dev` after the merge.
  - Acceptance: both migrations apply to `test` and, through the deploy, to production; the database refuses a task in
    another user's list, a column of another list, a second Inbox, and deleting a list that still has tasks. Deleting a
    user still removes all their rows.
  - Test: integration tests that try each of those directly in SQL; a check that `position` sorts by byte.
  - Depends on: T1.

- [x] **T3: Lists and folders service**
  - Do: `lists` module: Inbox on first use, create, rename and reorder lists and folders, move a list into or out of a
    folder, delete a folder. Deleting a list comes in T8. Add `fractional-indexing`.
  - Acceptance: the spec's "Lists and folders" criteria, except deleting a list.
  - Test: integration tests, with two Inbox creations at once; unit tests for names.
  - Depends on: T2.

- [x] **T4: Tasks service**
  - Do: `tasks` module: create, edit, complete, reopen, subtasks, move within a list and to another list, page of open
    tasks, page of completed tasks, one task with notes and subtasks.
  - Acceptance: the spec's "Tasks" and "Subtasks" criteria and the first three "Order" criteria, at service level.
  - Test: the order, all-or-nothing and paging tests from plan.md. Record the longest key after 1,000 moves.
  - Depends on: T3.

- [x] **T5: App shell and lists**
  - Do: tokens and shell from `ui.md`; sidebar with Inbox, lists and folders; create, rename, reorder (menu items) and
    delete a folder. Settings keep working inside the new shell.
  - Acceptance: every action works with the keyboard only and at 360px, in light and dark mode.
  - Test: e2e for each action; existing settings and auth e2e pass.
  - Depends on: T3, T0 part A.

- [x] **T6: List view and task detail**
  - Do: quick add, complete and reopen, "Completed" section, task detail with notes, priority and subtasks, moving to
    another list, paging and virtualised rows, optimistic changes with rollback. The counts from `ui.md`: open and
    completed tasks of a list, and subtask progress.
  - Acceptance: the spec's "Tasks" and "Subtasks" criteria in the browser; at most 200 task rows in the page with 5,000
    tasks. After the merge, the human uses it on production.
  - Test: unit tests for the client store; e2e for each action, an invalid value and a failed save.
  - Depends on: T4, T5.

- [x] **T7: Drag to reorder**
  - Do: first try the drag library on 5,000 virtualised rows, and record the result and choice in DEVLOG. Then dragging
    by mouse, touch and keyboard, screen reader messages, and the "Move" menu items.
  - Acceptance: the spec's "Order" criteria in the browser.
  - Test: e2e by mouse and by keyboard, order after a reload, a failed move that returns to its place.
  - Depends on: T6.

- [x] **T8: Trash**
  - Do: `trash` module and page: delete a task or list, undo, restore, delete for good, empty the trash.
  - Acceptance: the spec's "Trash" criteria, and "Deleting a list" under "Lists and folders".
  - Test: a table of cases for every restore rule; deleting a list for good while a separately deleted task, one with a
    board column and a subtask still point to it: all stay in the trash and can be restored; a forced failure halfway; e2e for undo, restore and empty.
  - Depends on: T7, T0 part B.

- [x] **T9: Tags**
  - Do: `tags` module; tags on a task; tag page, newest tasks first; create, rename and delete.
  - Acceptance: the spec's "Tags" criteria.
  - Test: integration tests, with names that differ only in case; e2e for adding, opening and deleting a tag.
  - Depends on: T8.

- [x] **T10: Search**
  - Do: turning input into a query, the search service, and the search page.
  - Acceptance: the spec's "Search" criteria.
  - Test: unit tests for the input cases in plan.md, "Risks"; integration tests for accents, prefixes, title before
    notes, subtasks and trash; e2e for one search.
  - Depends on: T8.

- [x] **T11: Board view**
  - Do: columns (add, rename, reorder, delete), the board, dragging between columns, and remembering the view.
  - Acceptance: the spec's "List view and board view" criteria.
  - Test: integration tests for column and position saved together, and for deleting a column; e2e by mouse and keyboard.
  - Depends on: T8.

- [x] **T11a: Search for words joined by punctuation** (found in T10, agreed by the human)
  - Reviewers: also the human reads the diff (rule 4: migration)
  - Do: a migration that rebuilds `tasks.search`, so that words joined by punctuation count one by one.
  - Acceptance: "eggs" finds "buy milk/eggs"; "example" and "anna@exa" find "anna@example.com"; a part of a web address finds it.
    T10's tests still pass.
  - Test: integration tests for these cases.
  - Depends on: T9, T10, T11 merged.

- [ ] **T11b: Fewer and faster browser tests** (asked for by the human: they take most of CI's time)
  - Reviewers: also the human approves the list of tests to drop, before any is removed
  - Do: record how long each e2e test takes in CI. List the tests to drop, to run at one size only, or to move to a unit or
    integration test, each with the test that still covers it. Layout, dragging and the main path of each feature keep both sizes.
    After the approval, make the changes. Measure two workers in each CI job, and keep them only if no test gets flaky.
  - Acceptance: every criterion in spec.md that a test covers today is still covered; CI's e2e time before and after is in the handoff.
    No unit or integration test is removed.
  - Test: the full e2e run passes in CI three times in a row, without retries.
  - Depends on: T11 merged.

- [ ] **T12: Proof with 10,000 tasks**
  - Do: the seed script; `EXPLAIN ANALYZE` for every query the spec names, saved in `docs/specs/003-core-tasks/speed.md`;
    frame times while dragging in the 5,000-task list. Fix what misses its target.
  - Acceptance: the spec's "Speed with 10,000 tasks" criteria. Then check every criterion and close the spec.
  - Test: an integration test that the named queries use their index; a unit test that the seed script refuses any
    database but `test`; frame times recorded by hand.
  - Depends on: T9, T10, T11, T11a, T11b.
