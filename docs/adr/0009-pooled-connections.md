# 0009: Pooled Postgres connections

- **Status:** accepted; the driver is confirmed by the measurements in task 003-T1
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

Option 1, if T1's measurements on a Vercel preview do not show it slower than option 2. T1 records the numbers here.

## Consequences

- One client for everything. Module code keeps calling `getDb()`.
- The first query on a cold instance pays for opening a connection.
- Better Auth runs with `transaction: true`, so a failed sign-in no longer leaves a user without a session.
- The pool must stay small, and use Neon's pooled address, so that many instances do not exhaust the database.

## What would change our mind

Fluid compute being unavailable, or cold starts that make the connection cost visible to the user.
