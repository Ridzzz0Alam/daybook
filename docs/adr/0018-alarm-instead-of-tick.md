# 0018: An alarm in place of a tick every minute

- **Status:** proposed
- **Date:** 2026-12-30
- **Deciders:** owner, Claude Opus 5.6 (draft)
- **Amends:** ADR 0002 (scheduler tick)

## Context

Reminders must go out within 60 seconds of their time, on free plans. ADR 0002 planned a Cloudflare cron that calls the app every minute. Each call asks the database, and Neon sleeps only
after 5 minutes without a query. So it would never sleep: about 730 hours a month at 0.25 CU are about 180 CU-hours, and the free plan has 100. Vercel's own cron runs at most once a day on our plan.

## Options considered

1. **Cron every minute.** Simple, and nothing can be forgotten. Uses the free hours up in about 16 days.
2. **Cron every minute that first looks at a stored "next moment" at Cloudflare.** The database sleeps. Needs the same messages as option 3, and is up to a minute late by design.
3. **One Durable Object with an alarm for the next moment.** On the free plan with SQLite storage. Alarms run at least once and usually within milliseconds; Cloudflare says up to a minute late when a machine fails.
   Cons: a Cloudflare-only feature, and the app must tell it about earlier moments.
4. **A paid database or a server that is always on.** Simple, but costs money every month.

## Decision

Option 3. Postgres stays the truth: the object holds one moment and no user data. The app tells it after the commit when the next moment becomes earlier, and each run answers with the next one.

Three nets for a message that gets lost: the app compares the confirmed moment with the planned one at every pull; an alarm comes at least every 6 hours; and the health check reports what is overdue.

## Consequences

- The database wakes only when something is due, and every 6 hours.
- A lost message can make a reminder late if no page is open. Rare, measured, and reported.
- Two systems to deploy. The worker is small and has no logic of reminders.
- Only production has a scheduler. Locally a script does its work.

## What would change our mind

A paid database plan, where option 1 is simpler. Many users, for whom something is always due anyway. Or the measurements missing 99% because of late alarms.
