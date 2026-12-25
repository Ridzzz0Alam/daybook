# 0010: Task order by fractional index, with a lock on the list

- **Status:** accepted; apps make the keys themselves since ADR 0003 (from 005-T4 on)
- **Date:** 2026-12-22
- **Deciders:** owner, Claude Opus 5.6 (draft)

## Context

The user drags tasks into their own order, in lists of thousands. A move should write one row. Two tabs can move tasks
to the same place at the same moment. From Phase 4, devices will also make moves offline.

## Options considered

1. **Whole numbers, renumbered on each move.** Simple to read. Cons: one move can rewrite the whole list.
2. **Floating-point numbers, halving the gap.** One row for each move. Cons: precision runs out after about 50 moves into
   the same gap.
3. **Text keys (fractional indexing).** One row for each move, and there is always a key between two others. Cons: keys
   grow with repeated moves into one gap, and two writers can compute the same key.

## Decision

Option 3, with the `fractional-indexing` package. The client says where the task goes ("after X"), and the server
computes the key while holding a lock on the list row, so writers take turns and never get the same key. Reads sort by
`(position, id)`, so the order is defined even if two keys were equal. The column uses `collate "C"`, because the
keys sort by byte.

## Consequences

- A move writes one task row. Moves within one list wait for each other, which one user will not notice.
- Neighbours include completed and deleted tasks, so bringing one back cannot cause a clash.
- Offline moves in Phase 4 cannot take this lock, so equal keys become possible. The `id` tie-break covers the order;
  Phase 4 must handle inserting between two equal keys.

## What would change our mind

Keys growing long in real use. Then a background job would rewrite one list's keys.
