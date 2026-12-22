# 0008: Foreign keys across modules

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** owner, Claude Opus 5.5 (draft)
- **Amends:** ADR 0001

## Context

ADR 0001 says a module never imports another module's `db/` code. Each module owns its tables, though, and
most tables point at another module's: `user_settings.user_id` points at `users` (spec 002). In Phase 2,
`tasks.list_id` points at `lists`, and `task_tags` at `tasks` and `tags`. Drizzle declares a Postgres foreign
key only through a reference to the other table's object (`.references(() => users.id)`), so the schema file
has to import it.

## Options considered

1. **No foreign keys across modules.** Keep the strict rule and check references in services. Cons: no
   cascades, orphan rows on a missed check, and every service re-implements what Postgres does for free.
2. **One shared schema file for every table.** Imports stay legal. Cons: modules no longer own their tables,
   and the file grows with every phase.
3. **Allow schema-only imports for foreign keys.** A module's `db/schema.ts` may import another module's table
   objects, only to pass them to `.references()`.

## Decision

Option 3, for any module's table:

- Only `db/schema.ts` may import from another module's `db/schema.ts`, and only table objects used in
  `.references()`.
- Nothing queries another module's table. Data still crosses modules only through `service/` exports.
- The reference must not form a cycle between two modules' schema files. Each module's foreign keys point
  "down" the dependency order: `auth` ← `settings`, `lists` ← `tasks` ← `task_tags`, and so on.

## Consequences

- Postgres enforces referential integrity and cascades across modules (for example, deleting a user deletes
  their settings), and drizzle-kit generates those constraints.
- Schema files now know other modules' tables. Renaming a table touches every module that references it.
  That cost is acceptable because foreign keys change rarely.
- Reviews check that a cross-module import in `db/schema.ts` appears only inside `.references()`. A lint
  rule for it can come later, if reviews miss one.

## What would change our mind

Extracting a module into its own service (ADR 0001's "What would change our mind"). Its foreign keys would
then become ids checked by the service, which is option 1 for that module only.
