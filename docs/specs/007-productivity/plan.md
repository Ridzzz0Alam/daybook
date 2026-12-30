# 007: Productivity tools, plan

- **Status:** draft, 2026-12-30, waits for the human's approval. No code before that.
- **Spec:** ./spec.md

## Approach

**Store what happened, work out the rest.** We store when a session began and which days were ticked. Whether a session is finished, how long a streak is and what a week added up to is never stored,
so it cannot be wrong or out of date. The rules are pure functions in `domain/`, and the browser and the tests use the same ones.

**Everything new travels through the sync of phase 4.** The new pages read the copy on the device and write to its outbox. So offline, two devices, signing out and "Undo" come with it, and no new way to the server is needed, except for settings and deleting a habit for good.

### Timer

A session has a start, a planned length, its pauses, and an end only if somebody ended it. All else follows from that:

| Question | Answer |
|---|---|
| Time left | planned length, minus the time since the start without pauses. Nothing counts down, so sleep and reload change nothing |
| Daybook was closed at the end | the session ended when its planned length was over. Nobody has to write that |
| Paused for more than 12 hours | it ended at the pause |
| Two timers offline at the same time | the earlier one ends where the later one starts |
| Shorter than a minute | not shown and not counted |

- Starting a second session also writes the end of the first, so deleting the second later does not bring the first back to life.
- The break is stored with the session before it, so breaks add no rows. The long break follows from the finished sessions of the day.
- The time is that of the device after the correction of phase 4 (`offset`), so a wrong clock does not make a session longer.
- **The sound:** a hidden page may run its timers only once a minute. We try a small Web Worker as the clock, first thing in T3, in Chrome, Edge and Firefox. The sound is allowed because the user pressed "Start".

**Time spent on a task.** A session keeps the id of the task and, if it repeats, the date of the occurrence. A completed occurrence knows both as well (ADR 0014), so its time is found without changing any session.
Reopening it cuts that tie, so the device then gives the sessions the id of the reopened task.

### Habits

- **One row for each habit and month,** with a mark for each day. Five years of 20 habits are 1,200 rows, not 36,000 (ADR 0020).
- The id of that row is worked out from the habit and the month. So two devices that both tick the first day of a month offline make the same row, not two.
- **A tick is a field, a press on a habit with a goal is an action.** For a tick the later change of that day wins. Presses add up on the server, and each counts once because its change has an id. So two devices with 3 glasses each make 6.
- **Skipping a week** is a skip mark on its first day. A week with a skip mark in it is a skipped week, also if the start of the week changes later.
- A habit keeps the list of its plans with the day from which each counts.

### Matrix, countdowns, statistics

- The matrix stores nothing. It is a view of the tasks and changes them with the actions that exist already.
- A countdown is one small row. Days are counted between calendar dates, with the functions of phase 3.
- **Statistics are worked out on the device,** from the copy, also offline. PLAN speaks of a cache on the server. We do not build one unless the measurement in T6 misses 500 ms (ADR 0020).
- Charts are our own SVG with a table next to each. No library.

## Modules

| Module | Holds |
|---|---|
| `focus` (new) | sessions and the rules of the timer |
| `habits` (new) | habits, their months, plans and streaks |
| `countdowns` (new) | countdowns |
| `statistics` (new) | only `domain/`: adding up. It gets tasks, sessions and habits from the caller |
| `tasks` | the rule of the matrix, in `domain/` |
| `settings` | lengths, sound, hidden tools |

## Data changes (migration 0008, only new tables)

| Table | Holds |
|---|---|
| `focus_sessions` | start, planned length, pauses, end, break, task, date of the occurrence, removed or not |
| `habits` | name, colour, plans, position, archived or not |
| `habit_months` | habit, month, for each day a mark (done, skipped) and a count |
| `countdowns` | title, date, colour, every year or not, removed or not |
| `tool_settings` | lengths of session and breaks, sound, hidden tools |

- Each synced table gets `field_clocks` and the three triggers of phase 4. **No existing table changes.**
- A session has no foreign key to its task, because it stays when the task is deleted for good. If the task is not there, it says "Deleted task".
- A deleted session or countdown is marked as removed, because what is gone for good can never come back, and "Undo" must work.

## Contract 0.9.0

New kinds `focusSession`, `habit`, `habitMonth`, `countdown`, the action `addToHabit`, and shared cases for timers and streaks in `test-vectors/focus/` and `test-vectors/habits/`.

**Older pages go on working.** A page of version 0.8 does not understand the new kinds, and one such row would stop its sync. So the server speaks both versions for now: to a page of 0.8 it does not send the new kinds, and takes its changes as before.
After the update a device must get what was left out. It loads everything once more, and shows the old copy until then. Waiting changes stay.

## On the screen

- `/app/focus`, `/app/habits`, `/app/matrix`, `/app/countdowns`, `/app/statistics`, all drawn from the copy. On a first visit they show that they are loading until it is there.
- A running timer is in the frame of every page and in the title of the tab. Only that small part is drawn each second.
- The new kinds are read apart from the tasks, so that adding a task does not work out habits again.
- Dragging uses the library of the board. The settings come with the profile, so they are known offline.

## Dependencies

None.

## System design concepts used

Event modelling, derived state, operation-based counters, deterministic ids, supporting two versions of a protocol at once, packing rows, measuring before caching.

## Risks

| Risk | What we do |
|---|---|
| The sound comes late in a hidden tab | tried first in T3. If 5 seconds are not possible in a browser, the human hears that before the page is built |
| The first download takes 4.0 of 5 seconds already | sessions are small and pages of rows can be larger; measured in T2, not at the end |
| An old page loses something in the update | an e2e test with a real 0.8 page and waiting changes, before anything of it goes live |
| The streak rules have many corners | the tables of the spec are shared cases, and a second, simple version checks random histories |
| A tick writes a whole month back | about 2 KB; measured |
| Reading more rows makes tasks slower | the measurements of phase 4 are repeated with the new data in T2 and T6 |

## Test strategy

- Unit: rules of the timer and of streaks with a fake clock, in several zones, over clock changes; statistics against a second, simple calculation with random data.
- Integration: triggers, isolation and prediction for each new kind; the simulator with sessions, ticks and presses.
- e2e: each page, also offline and with two browsers; a computer that slept (a clock that jumps); an old page; axe and 360px.
- By hand: the sound with the tab in the background.

## Small choices for the human

The spec leaves these open. They are in the plan as follows, unless you say otherwise:

1. **On a phone there is no sound when the screen is off** or another app is open, because the system stops the page. The session counts all the same. This changes only with phase 5.
2. When a habit changes between days and a number of times a week, its streak starts again, because one counts days and the other weeks. The longest one before stays as it was.
3. The first week of a habit with a number of times a week counts if the number was reached, and otherwise does not break anything, because it may have begun on a Saturday.
4. If the browser cannot keep a copy (storage is blocked), the new pages say so and show nothing.

## ADRs

- 0020, what is stored of sessions and habits, and where statistics are worked out: proposed.
- T1 brings ARCHITECTURE, sections 2 and 3, in line with it.
