# 0003: Local-first sync with a change log

- **Status:** accepted by the human, 2026-12-25, with spec 005
- **Date:** 2026-12-17, rewritten 2026-12-25
- **Deciders:** owner, Claude Opus 5.5 and 5.6 (drafts)

## Context

The app must work offline and stay consistent across phone and laptop. Edits can happen on two devices while both are offline. Completing a repeating
task or changing its rule writes several rows that have to fit together.

## Options considered

1. **Online-only, server as truth:** simplest; fails offline and feels slow.
2. **Local-first with a server change log and field-level last-write-wins:** works offline, predictable merges, moderate complexity, easy to explain.
3. **CRDTs everywhere:** strongest merge guarantees; heavier, harder to query in Postgres, more than a task app needs. They also merge fields, not rules such as
   "an occurrence is completed once".
4. **Off-the-shelf sync engine:** fast to adopt; hides the interesting part from the interview story.

## Decision

Option 2:

- **The server merges.** A device shows the confirmed copy with its waiting changes on top, and does not merge by itself. All devices agree because they all take over
  the same result.
- **Fields** go to the later change, by a hybrid logical clock stored for each field. The dates with the repeat rule, and the place, are groups that
  change as a whole. Completing and the trash are fields too.
- **Actions** on one occurrence of a repeating task are sent as what the user did, and run by our services. They name the occurrence, so doing them twice changes nothing.
- **The change log is one row for each synced row,** with the number of its last change, from a counter for each user. Triggers write it. The number is
  taken at the very end of the transaction, and the counter stays locked until the commit, so numbers become visible in order. Taken earlier, two transactions could
  wait for each other, one with the counter and one with a list.
- **The trash wins over changes.** They are still applied, and show after restoring. Deleting for good is final.
- **Notes** that collide keep the losing text as an earlier version.

## Consequences

- Apps make the position keys themselves, because offline nobody else can. This replaces the rule in ADR 0010 that they only name a neighbour. Two devices can make the same
  key; the order then goes by id.
- A device needs the server to see a merge, which it needs anyway to learn of the other change.
- Commits of one user wait for each other. With one user on a few devices, nobody notices. For shared lists, the counter would belong to the list.
- The log says what changed last, not the history. An activity feed would need its own table.
- Clocks for each field make rows larger.
- The correctness rests on a simulator with lost, repeated and reordered requests.

## What would change our mind

Real-time collaborative editing of the same note by several people: then CRDTs, for notes only.
