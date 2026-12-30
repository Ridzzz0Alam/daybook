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

- [x] **T4b: All screens on the copy, behind the switch**
  - Reviewers: high-risk (sync)
  - Do: tasks, repeats, lists, folders, columns, tags, trash, calendar and search read from the copy and write to the outbox if the switch is on.
  - Acceptance: all criteria of 003 and 004 hold with the switch on and off; spec "These work offline" with the page already open.
  - Test: all existing e2e tests both ways, and the same main paths offline.
  - Depends on: T4a.

- [x] **T5a: What the user sees of sync, and signing out**
  - Reviewers: high-risk (sessions, sign-out)
  - T5 is in two parts, decided by the human on 2026-12-28. **Both stay behind `DEVICE_COPY_ENABLED`.**
  - Do: the status and the panel "Sync", problems, earlier versions of notes, what needs a connection, signing out, a session that ended (`ui.md` 1 to 5).
    - The name of what a change is about is kept with the change when it is queued, because a pull may remove the row before the answer comes.
    - "Sign out" is one of the buttons that need a connection. While offline nothing of these is queued.
    - Signing out: send what waits or ask, end the session, delete the copy. From its start no tab writes any more. One that was interrupted is finished
      at the next start, on `/` too, because `/app` leads there without a session. A session that has already ended is no error.
    - Another user signs in: all tabs hear of it at once, and an old tab loads the page again. Changes of the first user stay for them.
    - "Add to notes" starts from what is in the field, also if not saved yet, and leaves the box if the text would pass 20,000 characters.
    - The panel has words for a session that ended while nothing waits.
  - Acceptance: spec "Accounts and privacy", "What the user sees" without installing; "If a change can no longer be done", "Notes changed on both".
  - Test: signing out interrupted at every step, with two tabs and two users; e2e of every state of the status; with the switch off nothing changes.
  - Depends on: T0, T4b.

- [x] **T5b: Opening offline and installing**
  - Reviewers: high-risk (sessions, what the service worker stores)
  - Do: service worker, the empty frame, updates of the app, manifest and icons (`ui.md` 6 and 7). With the switch off, production registers nothing.
    - Try first: settings and deleting for good in a page that was opened from the frame, once there is a connection again.
    - The frame has an address outside `/app` that does not begin with it. It holds no data of a user, shows the copy at once, and shows "You are offline"
      if there is no copy or it is not complete.
    - The last user, their time zone, first day of the week and language are kept on the device. `/app/settings` is drawn from them offline and in the frame.
    - An interrupted sign-out is finished in the frame too.
    - `/sw.js` is sent with `Cache-Control: no-cache`, passes on redirects to `/`, and keeps old files until no page needs them. With the switch off it removes
      a worker that is there.
    - The link to the manifest and the text "Install Daybook" are behind the switch.
  - Acceptance: spec "Offline", and installing under "What the user sees".
  - Test: with the switch off no service worker is registered; e2e offline at every kind of address, another user, an update with waiting changes, the way to
    switch the worker off.
  - Depends on: T5a.

- [x] **T4c: The copy for everyone**
  - Reviewers: high-risk (sync, deletes code that saves data)
  - Do: turn the switch on for the live site. Then remove the switch and the old server actions.
  - Two steps, decided by the human on 2026-12-28: (1) the icon, and the switch on for the live site; (2) after a few days of use with real tasks, the removal.
  - **Before anything is removed, the human tries all of T4b, T5a and T5b with the switch on.** Done on 2026-12-28, on a preview: everything works.
  - Decided by the human on 2026-12-30: a browser that cannot keep a copy can only read. A change that waits for the first download is never lost in silence: if that fails, it says
    so and can be tried again (`ui.md` 8).
  - The icon in the tab of the browser becomes the new one of 32 pixels (`ui.md` 7) together with the switch.
  - Acceptance: all criteria of 003 and 004 hold on the live site.
  - Test: all e2e tests.
  - Depends on: T5b, and the human's yes after trying it.

- [x] **T6: Speed, trying it out, closing**. Closed by the human on 2026-12-30; trying it out is still open (`docs/STATUS.md`).
  - Reviewers: the review of the whole phase
  - Do: measure with 10,000 tasks and fix what misses its target; a long run of the simulator; a DEVLOG entry; one list for the human to try on phone and laptop.
    **The list includes the open check of spec 004: the calendar with Narrator.**
  - Acceptance: spec "Speed". Every criterion checked. The criterion of spec 004 ticked, or its problems fixed.
  - Test: index test for the new queries.
  - Depends on: T4c.
