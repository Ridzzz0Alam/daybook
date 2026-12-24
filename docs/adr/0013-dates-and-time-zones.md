# 0013: All-day dates as dates, timed dates as instants with a zone

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** owner, Claude Opus 5.6 (draft)

## Context

A task is due on a day, or at a moment. A day must stay the same day in every time zone. A moment must stay the same moment
when the user changes zone (spec 004, Q2). ARCHITECTURE.md planned one `due_at timestamptz` with a flag `due_is_all_day`.

JavaScript's `Date` knows only UTC and the zone of the machine, so it cannot answer "what is 09:00 in Budapest". `Temporal` can.
The app runs on Node 24, which does not have it, and not every browser does.

## Options considered

1. **One instant and an all-day flag.** One column to sort by. Cons: an all-day date needs a made-up time in a made-up zone, and
   every reader must know which, or 5 March becomes 4 March.
2. **Two columns, `due_date date` and `due_at timestamptz`, of which at most one is set.** Each says exactly what it means, and the
   database can check it. Cons: a query over a range of days asks both.
3. **Local date, local time and zone, without an instant.** Good for repeats. Cons: "what is overdue" cannot use an index.

For the calculations: `Temporal` through `temporal-polyfill`, `luxon`, or our own code on `Intl`.

## Decision

Option 2. A timed date also stores the IANA zone it was entered in. The start of a task has the same two columns. Calculations use
`Temporal` from `temporal-polyfill`, which is the browser's own where it exists, only through `src/lib/dates/`. A local time that is
skipped moves forward by the gap, and one that happens twice is the first of the two: `Temporal`'s `compatible` rule.

## Consequences

- All-day dates cannot shift, whatever zone the server, the browser or the user is in.
- Ranges and sorting handle two kinds. The user's zone turns a range of days into a range of instants first.
- About 19 KB (gzip) more in the browser, until every browser we support has `Temporal`. Then only the import changes.
- ARCHITECTURE.md and the example in `contracts/sync-protocol.md` change with the migration.

## What would change our mind

A need for times that stay on the clock wherever the user is ("take pills at 08:00"). That is a third kind of date.
