# 0020: What is stored of sessions and habits, and where statistics are worked out

- **Status:** accepted, 2026-12-30
- **Date:** 2026-12-30
- **Deciders:** owner, Claude Opus 5.6 (draft)

## Context

Phase 6 needs timers, streaks and statistics that are right on every device, also offline. Since phase 4 each device has a copy of everything, and the first download with 10,000 tasks takes 4.0 of
5 seconds. Five years of 20 habits are about 36,000 ticks. PLAN expected statistics that are added up and cached on the server.

## Options considered

**Results**
1. **Store them** (finished, streak, totals for each day). Fast to read. Cons: two devices can disagree, and each change of an old day must correct them.
2. **Store only what happened and work out the rest.** Always right. Cons: worked out again and again.

**Ticks**
1. **One row for each tick.** Simple. Cons: 36,000 rows in the copy, more than three times what it holds now.
2. **One row for each habit and month,** each day merging alone, as tags on a task do. 1,200 rows. Cons: a tick sends the month back.
3. **All in the row of the habit.** Fewest rows. Cons: after five years each tick sends more than 100 KB back.

**Statistics**
1. **On the server, with a cache.** Cons: not offline, and a cache that has to be cleared.
2. **On the device,** from the copy.

## Decision

Option 2 each time. The row of a month has an id made from the habit and the month: a UUIDv7 with the first moment of the month (UTC) as its time and the other bits of the habit's id. The server checks it.
Pressing "+1" is an action that the server adds up; everything else is a field that merges by its clock.

## Consequences

- Streaks and totals cannot be out of date, and need no repair.
- The same functions can answer the public API on the server later.
- Whoever reads the database directly sees days inside a JSON column.
- Statistics take time on the device. The limit is 500 ms for a year, and T6 measures it.
- The learning goal "caching" of phase 6 is met only if the measurement asks for it. We say so, and do not build a cache for its own sake.

## What would change our mind

More than 500 ms for a year of statistics, or devices that no longer hold all data.
