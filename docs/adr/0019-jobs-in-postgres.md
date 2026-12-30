# 0019: Jobs and deliveries in Postgres

- **Status:** proposed
- **Date:** 2026-12-30
- **Deciders:** owner, Claude Opus 5.6 (draft)

## Context

A reminder must not get lost when the server stops, and must not come twice. Sending to a push or email service cannot be part of a database transaction, so "exactly once" is not possible: after a
crash nobody knows whether the message left. Phase 7 needs the same for webhooks.

## Options considered

1. **A queue as a service** (Cloudflare Queues, SQS, QStash). Retries are included. Cons: saving the task and adding to the queue are two systems, so a crash between them loses a reminder; we would need an outbox table anyway.
2. **A library on Postgres** (pg-boss, Graphile Worker). Proven. Cons: made for a worker that always runs and polls, which serverless functions and a sleeping database do not allow.
3. **Two tables of our own:** `jobs` (what is due when) and `deliveries` (one for each target).

## Decision

Option 3. Jobs are written in the transaction of the change. A run takes due jobs with `FOR UPDATE SKIP LOCKED`, and in one transaction marks them done, writes their deliveries and plans what comes next.
Then it sends outside of any transaction, under a lease of 30 seconds. Delivery is **at least once**, and the id of the delivery makes a second one harmless: as `tag` and `Topic` for push, and as `Idempotency-Key` for email.

The tables are in a module of their own, `jobs`, that knows no reminders.

## Consequences

- One transaction covers the task, its plan and its deliveries. No second system can disagree.
- Several runs at once are safe, so a repeated call from the scheduler does no harm.
- We own the code for retries and leases, and have to prove it: a test kills the process in the middle.
- A push that was swiped away and is then sent again shows a second time. We accept that.
- Finished jobs and deliveries are kept for 30 days for measuring, then deleted.

## What would change our mind

More than some hundred jobs a second, or work that takes minutes.
