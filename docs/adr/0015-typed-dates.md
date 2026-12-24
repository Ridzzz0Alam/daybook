# 0015: Our own parser for typed dates

- **Status:** proposed
- **Date:** 2026-12-24
- **Deciders:** owner, Claude Opus 5.6 (draft)

## Context

"Send report tomorrow 5pm" should give a date while typing. The spec has a table of phrases, and says which ones must give
nothing because they can mean two things.

## Options considered

1. **`chrono-node`.** Mature, 14 KB (gzip) for English. Tried on 25 phrases of the spec's table: 17 agree. "next week" is seven days from today, "wednesday" can be
   today, and "5/3", "at 5", "sun", "may" and "midnight" are all read as dates. It has no repeats. It can be configured, but then we maintain
   exceptions to someone else's rules.
2. **Our own parser** for the phrases in the table.
3. **A language model.** Understands more. Cons: slow, costs money, needs the network, and gives no fixed answer to test.

## Decision

Option 2: a pure function from text, now, zone and week start to a date and the place of the words. It knows a closed list of phrases.

## Consequences

- What is not in the table is not understood, by design. A wrong date is worse than none.
- The table is a file of shared test cases, so every app reads the same phrases in the same way.
- Another language needs its own words and cases.

## What would change our mind

Users who type many phrases that are not in the table, or several languages at once.
