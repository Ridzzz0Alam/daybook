# 0009: Pooled Postgres connections

- **Status:** accepted; driver confirmed by the measurements below (003-T1)
- **Date:** 2026-12-22
- **Deciders:** owner, Claude Opus 5.6 (draft)
- **Amends:** ADR 0007 (its expected choice of driver)

## Context

Phase 2 needs interactive transactions, which Neon's HTTP driver cannot run. ADR 0007 expected Neon's WebSocket driver
and left the choice to this plan. Since then we read Neon's current guide for Vercel: with Fluid compute, where one warm
function instance serves many requests, it recommends plain Postgres connections in a pool.

## Options considered

1. **`pg` (node-postgres) with a pool and Vercel's `attachDatabasePool`.** Neon's recommendation. A connection is opened
   once per warm instance and reused, and idle ones close before Vercel suspends the function. Cons: three new packages.
2. **Neon's WebSocket pool.** No new package, and drizzle-kit uses it already. Cons: a similar connection cost, without
   being the recommended way on Fluid compute.
3. **HTTP for reads and a pool for transactions.** Cons: two clients, and two sets of behaviour to test.

## Decision

Option 1. T1 measured all three on a Vercel preview (Fluid compute on, function and database both in Frankfurt). These are
the medians of three runs, each with 40 warm queries, 15 transactions and 10 new connections:

| | `pg` | WebSocket pool | HTTP (Phase 1) |
|---|---|---|---|
| Warm `select 1` | 1.1 to 1.6 ms | 2.3 to 3.5 ms | 2.4 to 3.4 ms |
| Transaction of four statements | 4.5 to 6.2 ms | 8.6 to 13.6 ms | not possible |
| New connection and first query | 22 to 28 ms | 18 to 26 ms | not applicable |

`pg` opens a connection a few milliseconds slower and does everything after that about twice as fast. The connections
were opened on an instance that was already running, so its start-up time is not in these numbers.

## Consequences

- One client for everything. Module code keeps calling `getDb()`.
- The first query on a cold instance pays for opening a connection.
- Better Auth runs with `transaction: true`, so a new user and its Google account are saved together or not at all. The
  session is not part of that transaction (Better Auth 1.7 creates it afterwards): a sign-in that fails there still
  leaves a user without a session, and the next sign-in works.
- The pool stays small (5), and uses Neon's pooled address, so that many instances do not exhaust the database.
  `DATABASE_URL` stays the direct address, which migrations use, and the client derives the pooled one from it.
- An attached pool keeps a function awake until its idle connections close, 5 seconds after the last query.
- `@neondatabase/serverless` is gone: drizzle-kit migrates through `pg` as well.

## What would change our mind

Fluid compute being unavailable, or cold starts that make the connection cost visible to the user.
