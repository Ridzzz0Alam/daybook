# 004: Time, tasks

- **Status:** approved by human, 2026-12-24

Each task is finishable in one agent session. Tick when merged.
Order of work: (T0 part A, T1) → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9 → T10 → T11 → T12 → T13 → T14 → T15.
Parts of `ui.md` are due before the first task that draws them: A before T3, B before T4, C before T10, D before T12.
T1 and T7 only add pure code, so they can also be done next to others when tasks may run in parallel.

Unless a task says otherwise: **Owner** is Claude Code, **Reviewers** are Claude Code (self-check), then Gemini Neon.
Every new service function gets a case in `describeIsolation` and a test that another user's id gives `not_found`.

- [x] **T0: UI design**
  - Owner: Gemini Neon (`ui.md` only, no code); parts C and D by Claude Code, decided by the human on 2026-12-24 to save Gemini Neon's limit
  - Reviewers: Claude Code, then the human approves the design
  - Do: write `ui.md` in four parts, with 360px and desktop, light and dark, keyboard, screen reader text, empty, loading and error states.
    A: dates on rows, cards and the detail, the date picker, typed dates in "Add a task". B: calendar frame, agenda, month, day.
    C: repeat picker, skip, "Only this one" or "This and all later ones", delete choices, undo. D: week, three days, dragging, timeline.
  - Acceptance: every UI criterion in spec.md has a screen or state; contrast meets WCAG AA; the routes are named.
  - Test: none (doc).
  - Depends on: spec and plan approved.

### Dates

- [x] **T1: Dates and time zones**
  - Reviewers: also the human reads the diff (rule 4: `contracts/`)
  - Do: `src/lib/dates/` on `temporal-polyfill` (ADR 0013); `fast-check`; the shared cases in `contracts/test-vectors/timezones/`.
  - Acceptance: spec "Time zones and daylight saving" for single dates, and "Shared test cases" for time zones.
  - Test: every shared case and the property tests, with the machine in two zones. The cases are written first.
  - Depends on: plan approved.

- [x] **T2: Dates in the database**
  - Reviewers: also the human reads the diff (rule 4: migration, `contracts/`)
  - Do: the migration with all columns, tables and indexes of the plan; set, change and remove dates, with undo; `createTask` with a date; dates in the
    pages and details that are read; the date form in `sync-protocol.md`; ARCHITECTURE.md.
  - Acceptance: dates survive saving and reading in any server zone; impossible ones are refused by the service and by the database; the old code
    runs on the new schema.
  - Test: integration tests for each rule and constraint, trash and restore with dates, `explain` for a range.
  - Depends on: T1.

- [x] **T3: Dates on screen**
  - Do: the date picker and time field in the detail, "Change date" in the task menu, date text on rows, cards and results, overdue, and "Today" that
    changes at midnight.
  - Acceptance: spec "Dates on a task".
  - Test: unit tests for the texts and the store; e2e for set, change, remove and undo, by mouse and keyboard, and for midnight with a fixed clock.
  - Depends on: T2, T0 part A.

### Calendar, first part

- [x] **T4: Calendar data and agenda**
  - Reviewers: also the human reads the new `userId`-scoped queries (rule 4)
  - Do: `service/calendar.ts`, the route, the calendar frame with view and date in the address, and the agenda.
  - Acceptance: spec "Calendar views" for the agenda; a range over 366 days is refused.
  - Test: integration tests for the edges of a range in several zones and for tasks that span it; e2e for the main path.
  - Depends on: T3, T0 part B.

- [x] **T5: Month and day**
  - Do: both views, moving around by keyboard, adding a task on a day or time, "+N more".
  - Acceptance: spec "Calendar views" for these two, also on days with 23 and 25 hours.
  - Test: unit tests for the grid and for placing tasks; e2e at both sizes, keyboard only at one.
  - Depends on: T4.

### Typed dates

- [x] **T6: Typing dates**
  - Reviewers: also the human reads the diff (rule 4: `contracts/`)
  - Do: the parser (ADR 0015) without the "every" phrases; the shared cases from the spec's table; marking, dismissing and "Keep as text" in "Add a task"
    and the date field.
  - Acceptance: spec "Typing dates", except repeats.
  - Test: every shared case, written first; property test: random text never throws, and the title is only ever shorter by the phrase; e2e for the main path.
  - Depends on: T3.

### Repeating tasks

- [x] **T7: The rule engine**
  - Reviewers: also the human reads the diff (rule 4: `contracts/`)
  - Do: the `recurrence` module (ADR 0014): strict parser, dates in a range, next date, the rule in words; the shared cases.
  - Acceptance: spec "Repeating tasks: the rule" and "Shared test cases" for rules; 2099 of a daily rule from 2000 in under 50 ms.
  - Test: shared cases first; property tests; random rules against `rrule-temporal`.
  - Depends on: T1.

- [x] **T8: Completing and skipping occurrences**
  - Reviewers: also the human reads the diff (rule 4: new `userId`-scoped queries)
  - Do: start and remove a repeat; complete, complete ahead, skip, undo, reopen; copies with subtasks; tag pages and search without copies; deleting for good.
    Services only, nothing on screen.
  - Acceptance: spec "one occurrence and the others" up to "Skip", and "Repeating tasks with subtasks".
  - Test: a table of "what happens next" cases first; two completions at once; a forced failure halfway; undo gives back exactly the same rows.
  - Depends on: T2, T7.

- [x] **T9: Changing one occurrence or the later ones**
  - Reviewers: also the human reads the diff (rule 4: new `userId`-scoped queries)
  - Do: "Only this one", "This and all later ones" with the split, "End before this one", and the number of moved dates that would be lost.
  - Acceptance: the rest of "one occurrence and the others".
  - Test: a table of split cases with both kinds of end; after random changes, the task's date is what the rule and rows give; a forced failure halfway.
  - Depends on: T8.

- [x] **T10: Repeats on screen**
  - Do: the repeat picker with the next three dates; complete, skip and undo in lists, boards and the detail; later occurrences in the calendar.
  - Acceptance: spec "the rule" for the picker; lists and counts show a repeating task once.
  - Test: unit tests for the store; e2e for the main path at both sizes, and completing from the calendar.
  - Depends on: T5, T9, T0 part C.

- [x] **T11: Changing repeats on screen, and "every ..."**
  - Reviewers: also the human reads the diff (rule 4: `contracts/`)
  - Do: the questions when changing a date or deleting; the weekday when all later ones move to another one; the "every" phrases in the parser and the shared cases.
  - Acceptance: the remaining criteria of "one occurrence and the others" and "Typing dates".
  - Test: shared cases; e2e for one change of each kind.
  - Depends on: T6, T10.

### Calendar, second part

- [x] **T12: Week and three days**
  - Do: both views, sharing the hours of the day view.
  - Acceptance: spec "Calendar views" for these two.
  - Test: unit tests for tasks at the same time and over midnight; e2e at both sizes.
  - Depends on: T5, T0 part D.

- [x] **T13: Dragging in the calendar**
  - Do: drag to another day or time by mouse and touch, in steps of 15 minutes; repeating tasks ask the question of T11. Starts with a trial on touch.
  - Acceptance: the spec's criterion on dragging, and a failed save that goes back.
  - Test: unit tests from pointer to date, also on days when the clocks change; e2e by mouse and touch.
  - Depends on: T11, T12.

- [x] **T14: Timeline**
  - Do: the timeline view, grouped by list. The easiest part of this spec to leave out if time is short: ask the human first.
  - Acceptance: spec "Calendar views" for the timeline.
  - Test: unit tests for the bars; e2e at both sizes.
  - Depends on: T12.

- [x] **T15: Speed proof and closing the spec** (the screen reader pass is still open and moved to 005-T6, decided by the human on 2026-12-25)
  - Do: add dates and repeats to the seed of 003-T12; `EXPLAIN ANALYZE` for every calendar query, saved in `docs/specs/004-time/speed.md`; the screen reader
    pass. Fix what misses its target.
  - Acceptance: spec "Speed". Then check every criterion and close the spec.
  - Test: the index test of 003-T12, with the new queries.
  - Depends on: all others.
