# 0012: Transactions across modules

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** owner, Claude Opus 5.6 (draft)
- **Amends:** ADR 0001

## Context

Deleting a list also deletes its tasks, and must happen completely or not at all. Lists and tasks belong to different
modules, which talk only through their `service/` exports (ADR 0001). A transaction has to span both.

## Options considered

1. **Put lists, tasks and trash in one module.** No boundary to cross. Cons: the largest module grows without limit.
2. **Events:** `lists` announces the deletion and `tasks` reacts. Cons: not all-or-nothing without an outbox, which
   arrives in Phase 5.
3. **Pass the transaction.** A coordinating service opens it and hands it to service functions of the other modules.

## Decision

Option 3. Service functions meant for this take the transaction as their first argument and `userId` as their second,
and live in the module's `service/in-transaction.ts`. A `trash` module without tables coordinates deleting and
restoring. Only `service/` code may open a transaction or pass one on.

## Consequences

- Each module still runs its own queries on its own tables.
- These functions are exports like any other, so the two-user isolation check covers them.
- Modules that share a transaction cannot be split into separate services without replacing it, for example with an
  outbox.

## What would change our mind

Extracting a module into its own service.
