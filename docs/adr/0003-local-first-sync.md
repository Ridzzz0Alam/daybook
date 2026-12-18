# 0003: Local-first sync with a change log

- **Status:** proposed (decide in Phase 4 planning)
- **Date:** 2026-12-17
- **Deciders:** owner, Claude Opus 5.5 (draft)

## Context

The app must work offline and stay consistent across phone and laptop. Edits can happen on two devices while
both are offline.

## Options considered

1. **Online-only, server as truth:** simplest; fails offline and feels slow.
2. **Local-first with a server change log and field-level last-write-wins (HLC ordering):** works offline,
   predictable merges, moderate complexity, easy to explain.
3. **CRDTs everywhere (e.g. a CRDT library):** strongest merge guarantees; heavier, harder to query in Postgres,
   more than a task app needs.
4. **Off-the-shelf sync engine:** fast to adopt; hides the interesting part from the interview story.

## Proposed decision

Option 2. Client stores data in IndexedDB, pushes idempotent mutations, pulls changes by cursor. Conflicts are
resolved per field with hybrid logical clocks. Revisit CRDTs for long-form notes only if concurrent text edits
become a real problem.

## Consequences

- Need a `changes` table, device cursors, processed-key tracking and tombstones.
- Need a deterministic test harness that simulates offline devices, duplicated and reordered requests.

## What would change our mind

Real-time collaborative editing of the same note by several people.
