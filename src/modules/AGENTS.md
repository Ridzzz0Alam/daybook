# src/modules: the domain modules

One folder for each part of the domain. Which module owns what: `docs/ARCHITECTURE.md`, section 2.

- `domain/`: types and rules, pure, no I/O. The browser may import it.
- `service/`: use cases and transactions. The only layer that uses `db/`, and all that other modules, pages and server actions may use.
- `db/`: `schema.ts` and queries. Another module's `db/` is off limits, except in `schema.ts` for `.references()` (ADR 0008).

## Traps
- Every service function takes `userId`, and every query is scoped by it. Another user's id gives `not_found`, as if the row did not exist.
- Services return a `ServiceResult` (`src/lib/service-result.ts`). They throw only for programmer errors.
- A new service function needs a case for `checkIsolation` (`src/test/tenancy.ts`). Leaving one out of `IsolationCases` is a type error.
- New or changed queries on user data are read by the human before the merge (`docs/WORKFLOW.md`).
- Files that touch the database are tested in `*.integration.test.ts`, which use the shared `test` branch of Neon, and in CI a database of their own.
