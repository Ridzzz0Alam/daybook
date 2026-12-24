# 004: Time, plan

- **Status:** approved by human, 2026-12-24
- **Spec:** ./spec.md

## Approach

**Two kinds of date (ADR 0013).** An all-day date is a `date`. A timed date is a `timestamptz` with the zone it was entered in. A
task has at most one of them as its due date, and its start is of the same kind. All calculations go through `src/lib/dates/`, the only
place that imports `Temporal`. "Now", the zone and the week start are always arguments, so nothing depends on the machine.

**Repeats (ADR 0014).** A pure module, `recurrence`, turns a rule and a range into calendar dates. The task row always has the date
of the current occurrence. A second table has the rule, and a third a row for each occurrence that was moved, skipped or completed ahead.

What happens to a repeating task, always in one transaction that holds the lock on its list:

| Action | Writes |
|---|---|
| Complete the current one | a completed copy with its subtasks, before it in the order; `repeats_from` and the date move on; the subtasks open again |
| Complete a later one | the same copy, and a `completed` row; the repeating task keeps its date and its ticks |
| Skip | the current one: the date moves on. A later one: a `skipped` row |
| Move only this one | a `moved` row with the new date |
| Change this and all later ones | the current one: the rule starts again there. A later one: the old rule ends before it, and a new task gets the rest |
| End before this one | `UNTIL` in the rule |

"Moves on" means: to the open occurrence with the earliest date after the completed one that is not before today in the user's
zone. A moved occurrence counts with its new date. Everything skipped over is gone, and rows that no longer matter are deleted, so a
daily task does not collect rows for years. If nothing is left, the repeating task itself is completed.

A second "complete" for the same occurrence finds it over or already in a row, and changes nothing.

**Undo.** Five changes offer it: complete, skip, end, remove the due date, and "Keep as text". Before such a change, the service
saves the task's dates, rule, rows and ticked subtasks as one snapshot, with an id. "Undo" sends that id. Only the last snapshot of a task is
kept, and any later change to its dates makes it invalid, so an old "Undo" never overwrites newer work.

**Calendar.** One service function answers "everything between these two days" and one "everything overdue". The database gives the
tasks with a date in the range by index, and the user's repeating tasks with their rows. The service adds the later occurrences. The
views are different drawings of the same answer. They read and change tasks through the existing `TaskStore`, so a change in the calendar
shows in the list and the other way round. Agenda comes first, because it is also the accessible form of all others.

**Typed dates (ADR 0015).** A pure parser in the browser. The server gets a title and a date, never a phrase.

**Dragging in the calendar** uses pointer events. `@hello-pangea/dnd` moves items between lists and has no idea of hours or a grid.
"Change date" does the same without dragging, and is built first.

**Delivery.** Each task can go to production alone. The repeat option appears only when completing, skipping and undoing work (T10).

## Modules and files affected

- `src/lib/dates/` (new): local date and time to instant and back, "today", ranges of days, formatting. No database.
- `src/modules/recurrence/domain/` (new): parse and write a rule, dates in a range, next date, the rule in words. Pure.
- `src/modules/tasks/`:
  - `domain/schedule.ts` (what a valid due date and start are), `domain/phrases/` (the parser);
  - `service/schedule.ts` (set and remove dates), `service/repeats.ts`, `service/change-repeats.ts`, `service/undo-schedule.ts`, `service/calendar.ts`;
  - `db/schedule-schema.ts` and queries for each. `createTask` also takes dates. `completeTask` hands a repeating task to `repeats.ts`.
- `src/modules/trash/`: deleting for good first clears `repeat_of` on the completed copies.
- `src/app/app/`: `dates/` (picker, date text, the clock that notices midnight), `calendar/` (views), and changes in `tasks/`, `board/`, `search/`.
- `src/app/api/web/calendar/`: `GET` for a range and for overdue tasks.
- `contracts/`: test vectors and the dates in `sync-protocol.md`. ARCHITECTURE.md: modules, data model.

New dependencies, each added in the task that needs it, at a version old enough for pnpm's release-age rule:

| Package | Why | Task |
|---|---|---|
| `temporal-polyfill` | dates and zones; 19 KB gzip, uses the browser's own `Temporal` where there is one | T1 |
| `fast-check` (development) | property-based tests, which the spec asks for | T1 |
| `rrule-temporal` (development) | an independent second opinion for our rule engine in tests | T7 |

Tried on 2026-12-24 outside the repo, on Node 24: every form of monthly and yearly rule in the spec, `WKST`, the gap and the overlap in Budapest,
the skipped midnight in Santiago. `rrule-temporal` leaves out 28 March for a daily task at 02:30, where the spec wants 03:30. Working out dates first and
the time afterwards gives the spec's answer. A daily rule from 2000 gave 2099 in 8 ms, and 300 weekly rules gave six weeks in about 100 ms, with that library.
Our own engine has not been written or measured.

## Data changes

Two migrations, only adding things (ADR 0005). 0005 (T2) creates everything except three columns of `task_repeats`, which 0006 (T8) adds: the
task's row can have the dates of a moved occurrence, so it cannot say what the later ones are like. No other task changes the schema.

New columns on `tasks`, all nullable:

- `due_date date`, `due_at timestamptz`, `start_date date`, `start_at timestamptz`, `time_zone text`.
- `occurrence_date date`: the original date of the occurrence it shows, on repeating tasks and completed copies.
- `repeat_of uuid`: on a completed copy, the repeating task; on its subtasks, the subtask they were copied from.

Check constraints: not both kinds of due date; a start only with a due date of its kind, and not after it; `time_zone` exactly when `due_at` is
set; subtasks have no dates. `(repeat_of, user_id)` is a foreign key to `tasks` without cascade, like `parent_id`.

New tables. Each has `user_id`, a key to `tasks (id, user_id)` that includes it, and goes with its task (cascade):

- `task_repeats`: `task_id` (primary key), `rule text`, `starts_on date`, `clock_time time null`, `repeats_from date`. `clock_time` is kept
  because a time in a gap cannot be read back from `due_at`. From 0006, all nullable: `time_zone text` (exactly when `clock_time` is set),
  `start_days_before integer` (not negative) and `start_time time` (exactly when the task is timed and has a start).
- `task_occurrences`: `(task_id, original_date)` (primary key), `state` (`moved`, `skipped`, `completed`), and for `moved` the same date columns as a task.
- `schedule_undos`: `task_id` (primary key), `change_id uuid`, `snapshot jsonb`, `created_at`. The snapshot is checked with Zod when it is read.

| Index on `tasks` | For |
|---|---|
| `(user_id, due_date, id)` where not deleted, `due_date` set | all-day tasks in a range, overdue |
| `(user_id, due_at, id)` where not deleted, `due_at` set | timed tasks in a range, overdue |
| `(user_id, id)` where not deleted and a start is set | tasks that began before the range and end after it |
| `(user_id, repeat_of)` where set | clearing it before deleting for good |

`task_repeats (user_id)` finds the repeating tasks. Tag pages and search get `repeat_of is null`. T2 tries the plans, T15 proves them on 10,000 tasks.

## API changes

No public API. Internal server actions and `GET /api/web/calendar`, checked with Zod, 401 when signed out, at most 366 days. Results are the
usual `invalid` and `not_found`, and one new error, `out_of_date`, when an "Undo" or an occurrence no longer applies.

`contracts/` changes, so the human reads those diffs: vectors for time zones (T1), phrases (T6) and rules (T7), and in `sync-protocol.md` the
all-day form of a date. All additions to a draft. The names of the example cases stay.

## System design concepts used

- **Instants, zones and civil dates**, and why one timestamp cannot be all three.
- **Daylight-saving gaps and overlaps**, with one policy, tested.
- **Expand on read** against storing ahead, with **sparse exceptions**.
- **Derived data** on the task row, updated in the same transaction as its source.
- **Idempotent commands:** completing an occurrence twice does one thing.
- **Property-based and differential testing** of the rule engine.
- **Shared test vectors** as the contract between apps.

## Risks and edge cases

- **The date on the task row could disagree with the rule.** One function writes both, and an integration test compares them after random changes.
- **Moved past others.** An occurrence can be moved behind later ones. "Current" goes by the new date, the identity by the original one. Unit
  tests have a table of such cases before the code.
- **`date` columns and drivers.** `pg` turns a `date` into a JavaScript `Date` in the server's zone unless told otherwise, which is the very bug
  this spec forbids. T2 checks that dates arrive as text, and runs the tests in two zones.
- **"Today" on the server and in the browser.** Both use the zone from the settings and one "now" that the server sends, or React finds a difference.
- **Undo after the list was changed or the task deleted:** `out_of_date`, with a message, and nothing changes.
- **Splits:** completed-ahead and skipped rows go to the new task with their dates. If the rule then gives the same date, it does not come back.
- **Views with hours on a changing day** have 23 or 25 hours. Rows are placed by instant, not by "minutes since midnight".
- **Library details** (Drizzle's `date` and `time` types, Next.js caching with "now") must be checked in the docs when each task starts.

Choices this plan adds, confirmed by the human on 2026-12-24:

- Subtasks can be ticked on the current occurrence only. A later one shows them, open, without a checkbox.
- A reopened completed occurrence appears just above its repeating task.
- Undo works for the last change of dates on a task only.

## Test strategy

- **Unit:** every shared case; the parser; the rule engine, with random rules against `rrule-temporal`, except where the two should differ; the table of
  "what happens next" cases; the store. The date tests run with the machine in two different zones.
- **Integration (Neon `test`):** every service function with `describeIsolation`; each row of the action table; two completions at once; a
  forced failure halfway through completing, splitting and changing; undo restores exactly what was there; trash and restore with moved and skipped ones.
- **E2E:** layout, dragging and the main path of each feature at 360px and desktop width, the rest at one size, as decided in 003-T11b. The browser's clock
  and zone are fixed in these tests.
- **Speed (T15):** the seed of 003 with 3,000 dated and 300 repeating tasks, recorded plans.
- **By hand:** a screen reader pass on the picker, month and agenda.

## ADRs

All accepted with this plan:

- 0013: all-day dates as dates, timed dates as instants with a zone.
- 0014: work out occurrences when reading, and store only what the user touched.
- 0015: our own parser for typed dates.
