# 005: Offline and sync, tasks

- **Status:** approved by human, 2026-12-25

Order: T1 → T2 → T3 → T4a → T4b → T5 → T4c → T6. T0 is due before T5.
Owner is Claude Code unless it says otherwise. "High-risk" means a second review and the human's yes before the merge (`docs/WORKFLOW.md`). Sync is always
high-risk, so in this phase that is every task with code.

- [x] **T0: UI design**
  - Owner: Claude Code (`ui.md` only), decided by the human on 2026-12-25
  - Reviewers: the human approves the design
  - Do: the status in the frame, waiting and failed changes, the box for an earlier version of notes, signing out with waiting changes, what needs a connection,
    the first download, icons and name of the installed app.
  - Acceptance: spec "What the user sees", at 360px and on the desktop, light and dark, with keyboard and screen reader texts.
  - Test: none (doc).
  - Depends on: spec approved.

- [x] **T1: Clocks, merge rules and the contract; trial of opening offline**
  - Reviewers: high-risk (`contracts/`)
  - Do: `src/modules/sync/domain/` with HLC, groups of fields and merge, all pure; `contracts/sync-protocol.md` and the shared cases. In a throwaway branch: a service
    worker with the empty frame, on the laptop and on the human's phone. ADR 0017 from the result.
  - Acceptance: spec "Shared test cases" and the two rules on later changes. The trial opens three addresses without a connection.
  - Test: shared cases, `fast-check`: any order of the same changes gives the same result.
  - Depends on: spec and plan approved.

- [x] **T2: Sync on the server**
  - Reviewers: high-risk (migration, sync, every query)
  - Do: migration 0007 with the triggers, `push` for fields and actions, `pull` with the cursor, too old cursors, note versions. Nothing in the app uses it yet.
  - Acceptance: spec "Two devices" and "Getting it there safely" for the server.
  - Test: integration, isolation, and the simulator with simple devices.
  - Depends on: T1.

- [x] **T3: The copy on the device**
  - Reviewers: high-risk (sync)
  - Do: IndexedDB, outbox, engine, tabs, first download. The simulator uses this code for its devices. Behind a switch, off for the live site.
  - Acceptance: waiting changes survive a closed browser; two tabs agree; the first download does not block the page.
  - Test: unit with `fake-indexeddb`, simulator, e2e with two browsers and the switch on.
  - Depends on: T2.

T4 was split on 2026-12-26 with the human's yes. The live site switches over only after T5, because signing out does not delete the copy before that.

- [x] **T4a: What waiting changes do**
  - Reviewers: high-risk (sync)
  - Do: the copy with the waiting changes on top, as pure functions: fields, completing, the trash, tags, deleting, and the actions on repeating tasks. Nothing on the screen.
  - Acceptance: what a device shows before sending is what it shows after sending and receiving, if no other device changed anything.
  - Test: unit, and against the real server with random changes.
  - Depends on: T3.

- [ ] **T4b: All screens on the copy, behind the switch**
  - Reviewers: high-risk (sync)
  - Do: tasks, repeats, lists, folders, columns, tags, trash, calendar and search read from the copy and write to the outbox if the switch is on.
  - Acceptance: all criteria of 003 and 004 hold with the switch on and off; spec "These work offline" with the page already open.
  - Test: all existing e2e tests both ways, and the same main paths offline.
  - Depends on: T4a.

- [ ] **T5: Opening offline, installing, and what the user sees**
  - Reviewers: high-risk (sessions, sign-out)
  - Do: service worker, manifest and icons, the status, failed changes, earlier versions of notes, signing out, a session that ended, updates of the app.
  - **All of it stays behind `DEVICE_COPY_ENABLED`,** also registering the service worker and everything the user sees of sync. With the switch off, production registers nothing.
  - Acceptance: spec "Offline", "Accounts and privacy", "What the user sees".
  - Test: with the switch off no service worker is registered; e2e offline at every kind of address, sign-out, another user, an update with waiting changes.
  - Depends on: T0, T4b.

- [ ] **T4c: The copy for everyone**
  - Reviewers: high-risk (sync, deletes code that saves data)
  - Do: turn the switch on for the live site. Then remove the switch and the old server actions.
  - **Before anything is removed, the human tries all of T4b and T5 with the switch on.**
  - Acceptance: all criteria of 003 and 004 hold on the live site.
  - Test: all e2e tests.
  - Depends on: T5, and the human's yes after trying it.

- [ ] **T6: Speed, trying it out, closing**
  - Reviewers: the review of the whole phase
  - Do: measure with 10,000 tasks and fix what misses its target; a long run of the simulator; a DEVLOG entry; one list for the human to try on phone and laptop.
    **The list includes the open check of spec 004: the calendar with Narrator.**
  - Acceptance: spec "Speed". Every criterion checked. The criterion of spec 004 ticked, or its problems fixed.
  - Test: index test for the new queries.
  - Depends on: T4c.
