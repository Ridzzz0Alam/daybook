# 0014: Work out occurrences when reading, and store only what the user touched

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** owner, Claude Opus 5.6 (draft)

## Context

A task can repeat for ever. Lists show its current occurrence, the calendar also the later ones. One occurrence can be
moved, skipped or completed alone. From Phase 4 this must work offline, and from Phase 5 reminders ask for the next one.

## Options considered

1. **Work out on read.** Store the rule, and a row only for an occurrence that the user touched. Endless rules cost nothing. Cons:
   every client needs the same logic, and the calendar cannot sort or page in SQL alone.
2. **Store occurrences some months ahead.** Simple queries. Cons: needs a job to add more, a changed rule rewrites many
   rows, and sync sends them all.
3. **Store only the current one and move its date.** Smallest. Cons: no later occurrences in the calendar.

## Decision

Option 1, with these parts:

- **The rule works on dates, not times.** It gives calendar dates. The clock time and zone are put on afterwards (ADR 0013). So a time
  in a daylight-saving gap moves forward, and the occurrence is never lost. No supported rule repeats within a day.
- **An occurrence is identified by the date the rule gave it,** also after it was moved.
- **The task row holds the current occurrence's date,** so lists, "overdue" and the calendar's index need no rule.
- **`repeats_from`:** occurrences from before this date are over. Completing or skipping moves it on, past missed dates. A moved
  occurrence stays open, also when its original date is before `repeats_from`, until it is completed or skipped, or until its new
  date has passed and the task moves on.
- **Completing an occurrence copies the task,** with its subtasks, as a completed task. The repeating task moves on.
- **The engine is our own,** for exactly the parts of RFC 5545 in the spec, about 200 lines.

Why not a library: `rrule-temporal` 2.3.2 gave the right dates for every rule we tried, but it leaves out times in a gap, it accepts far more than
the spec allows, so a strict parser is needed anyway, and it is 65 KB (gzip) in the browser, which must work out the next date
before the server answers. It becomes a development dependency: tests compare our engine with it on random rules.

## Consequences

- Changing a rule writes a few rows, whatever its length.
- Each native app needs the engine too. `contracts/test-vectors/recurrence/` keeps them the same.
- The date on the task row is derived. Every change to a repeat updates it in the same transaction, in one place in the code.
- `UNTIL` is stored as a date, the last day that counts. RFC 5545 wants a UTC time there when the task has a time, so calendar feeds
  (Phase 8) must convert it.
- The history of a repeating task is made of ordinary completed tasks. Tag pages and search leave them out by `repeat_of`.

## What would change our mind

Rules within a day, or shared calendars where others edit single occurrences.
