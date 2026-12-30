# 007: Productivity tools, tasks

- **Status:** approved by human, 2026-12-30

Order: T1 → T2 → T3 → T4 → T5 → T6. T0 is due before T3.
Owner is Claude Code unless it says otherwise. "High-risk" means a second review and the human's yes before the merge (`docs/WORKFLOW.md`).

- [ ] **T0: UI design**
  - Owner: Gemini Neon (`ui.md` only)
  - Reviewers: Claude Code, then the human approves the design
  - Do: the five pages, the timer in the frame and in an open task, the group in the sidebar, settings, charts with their tables, empty pages.
  - Acceptance: spec "What the user sees", at 360px and on the desktop, light and dark, with keyboard and screen reader texts.
  - Test: none (doc).
  - Depends on: spec approved.

- [ ] **T1: Rules, tables and the server**
  - Reviewers: high-risk (migration, contract, sync, deleting for good)
  - Do: rules of timer, habits and countdowns with shared cases; migration 0008 with triggers; contract 0.9.0 next to 0.8; the new kinds and `addToHabit` in push and pull; services for settings and for deleting a habit. `addToHabit` also takes -1, for taking one off, and the count never goes below 0 (the human's note).
  - Acceptance: the tables of the spec pass as shared cases. A device of 0.8 syncs as before and gets none of the new kinds.
  - Test: shared cases, random histories, triggers, isolation, two devices that press at the same time.
  - Depends on: plan approved.

- [ ] **T2: The copy on the device**
  - Reviewers: high-risk (sync, the update of the copy)
  - Do: prediction and actions for the new kinds, loading everything once after the update, reading them apart from the tasks, the simulator. Nothing on the screen yet.
  - Acceptance: spec "Offline, devices and users". The measurements of phase 4 hold with the new data.
  - Test: prediction against the server, the simulator with 200 seeds, e2e with an old page and waiting changes, first download and opening measured.
  - Depends on: T1.

- [ ] **T3: Focus timer**
  - Reviewers: the review of the whole phase
  - Do: first the trial of the sound in a hidden tab. Then the page, the timer in the frame, in the title and in an open task, breaks, the list of sessions, settings, the group in the sidebar with hiding.
  - Acceptance: spec "Focus timer".
  - Test: e2e with a clock that jumps, reload, offline, two browsers.
  - Depends on: T0, T2. From here on the human can use the timer.

- [ ] **T4: Habits**
  - Reviewers: the review of the whole phase
  - Do: the page, ticking, adding and taking off, skipping a day or a week, earlier days, plans, order, archive and deleting for good.
  - Acceptance: spec "Habits".
  - Test: e2e for each kind of habit, also offline; midnight and a change of the zone.
  - Depends on: T3 (the group in the sidebar).

- [ ] **T5: Matrix and countdowns**
  - Reviewers: the review of the whole phase
  - Do: both pages, moving tasks between fields with and without dragging, asking for the date.
  - Acceptance: spec "Matrix" and "Countdowns".
  - Test: every field and move, midnight, 29 February, 10,000 tasks.
  - Depends on: T4.

- [ ] **T6: Statistics, speed, closing**
  - Reviewers: the review of the whole phase
  - Do: adding up, the page, charts with tables; measuring everything under "Speed"; DEVLOG; a list for the human to try.
  - Acceptance: spec "Statistics" and "Speed". Every criterion checked.
  - Test: the second calculation with random data; sessions over midnight; deleted and restored tasks.
  - Depends on: T5.
