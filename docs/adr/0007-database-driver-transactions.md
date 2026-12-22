# 0007: Database driver and transactions

- **Status:** accepted; the driver choice is amended by ADR 0009
- **Date:** 2026-12-19
- **Deciders:** owner, Claude Opus 5.5 (draft)

## Context

The app uses Drizzle over Neon's HTTP driver (`drizzle-orm/neon-http`, `src/lib/db/client.ts`): one HTTP request
per query and no pool, which suits serverless functions. The HTTP driver cannot run interactive transactions,
where code reads, decides and then writes inside one transaction. Phase 1 can live without them: Better Auth's
Drizzle adapter defaults to `transaction: false`, and the settings writes are single statements. Phase 2 cannot.
Moving a task between lists, writing a task together with its change-log entry (sync, ADR 0003), and
fractional reordering all need several statements to succeed or fail together.

## Options considered

1. **Keep Neon HTTP everywhere and avoid transactions.** Cons: the change log and the data it describes can
   disagree after a partial failure, which breaks sync.
2. **Neon's serverless driver over WebSockets (`drizzle-orm/neon-serverless` with `Pool`).** Supports
   interactive transactions, and drizzle-kit already uses it for migrations. Cons: a connection to open per
   request on Vercel, and a little more latency on the first query.
3. **node-postgres against Neon's pooled endpoint.** Standard and well known. Cons: TCP connections from
   serverless functions need care with pooling and suspend.

## Decision

Keep Neon HTTP for Phase 1, with Better Auth's adapter set to `transaction: false`. Switch the app's client to an
interactive-transaction driver at the start of Phase 2; option 2 is the expected choice. The Phase 2 plan
confirms the driver against current docs, measures latency, and then sets Better Auth to `transaction: true`.

## Consequences

- During Phase 1, a Better Auth sign-in that fails halfway can leave a user row without a session. The next
  sign-in recovers.
- Phase 1 code must not depend on several writes succeeding together; reviews check this.
- Phase 2 changes `src/lib/db/client.ts` and the test setup in one place. Module code keeps calling `getDb()`.

## What would change our mind

Neon's HTTP driver gaining interactive transactions, or measured latency on Vercel making option 2 worse than
option 3.
