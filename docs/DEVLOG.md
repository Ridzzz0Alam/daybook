# Dev log

Problems hit and decisions made, written as I go. This is the raw material for interview answers, so write
each entry as a short story. Newest on top.

<!-- Template

## YYYY-MM-DD: <title>
**As a user:** what was annoying or broken.
**Problem:** what was actually going on technically.
**Options:** what I considered, with trade-offs.
**Decision:** what I chose and why (link the ADR if there is one).
**Result:** how I verified it (test, metric, before/after numbers).
**What I'd do at scale:** how the answer changes with 1M users.
-->

## 2026-12-18: CI without pull requests
**As a user:** I want every pushed branch checked automatically, so broken code is caught before it reaches `main`.
**Problem:** this repo merges branches straight into `main` with no pull requests, so the usual "required checks
on a PR" gate does not exist. CI also needs a database for integration and e2e tests without ever touching
`dev` or production.
**Options:** run e2e against `pnpm dev` (fast, but not what ships) vs a production build; a Neon branch per CI
run (isolated, but needs a Neon API key in CI) vs the existing `test` branch; actions pinned by tag vs by
commit SHA.
**Decision:** two jobs on every push: `check` (lint, typecheck, Vitest with `TEST_DATABASE_URL`) and `e2e`
(Playwright against `pnpm build && pnpm start`, with `DATABASE_URL` set to the `test` branch, which also lets
e2e call `/api/health` against a real database). Actions pinned to full commit SHAs (a moved tag cannot change
what runs), read-only token, `persist-credentials: false`, secrets only on the steps that need them.
No required status checks on `main`: the merge commit is created locally, so a required check could never have
passed on it before the push; instead the merging agent runs the checks on the merged result (review rule 6),
and CI runs again on `main` after the push.
**Result:** the first run was green (both jobs under a minute); a throwaway branch with `expect(1).toBe(2)`
turned the `check` job red, then the branch was deleted.
**What I'd do at scale:** pull requests with required checks and a merge queue, so `main` only ever receives
commits CI has already passed; a Neon branch per CI run so concurrent runs cannot race on one shared test
database.

## 2026-12-18: A health check that never hangs and is never cached
**As a user:** I want an uptime monitor to tell me within seconds when the app or its database is down.
**Problem:** Neon suspends idle computes, so the first query after a pause is slow, and a database that is down
can leave a request hanging until the platform kills it. Separately, with Next 16's Cache Components a `GET`
route handler can be prerendered at build time, which would freeze "ok" into a static file.
**Options:** abort the query through the driver's fetch options (driver-specific) vs racing the ping against a
timer (works with any driver; the slow query still finishes in the background); `export const dynamic`
(not allowed with Cache Components) vs `await connection()`.
**Decision:** `select 1` raced against a 3 s timer; any throw, rejection or timeout reports `503
{"status":"error","db":"unreachable"}`. The log line carries only the error message, never the error object.
`connection()` keeps the route per request, and `Cache-Control: no-store` stops any cache in between.
**Result:** `next build` lists `/api/health` as dynamic (ƒ). Against `next start`: 200 with the `dev` database,
and 503 in 3.08 s with an unreachable host. Unit tests cover throw, reject and timeout; integration tests call
the route against the Neon `test` branch and an unreachable host.
**What I'd do at scale:** split liveness (process up, no db) from readiness (dependencies up) so a database
blip does not make a load balancer kill healthy instances, and cache the db result for a few seconds so many
monitors do not each cost a query.

## 2026-12-18: Connecting Drizzle to Neon (driver, URL, version)
**As a user:** I want the app to reach its database reliably on Vercel without paying for a connection pooler.
**Problem:** Neon offers a direct and a pooled connection string, and several drivers (HTTP, WebSocket, TCP).
Drizzle's docs now default to the 1.0 release candidate, while npm's `latest` is 0.45.4.
**Options:** pooled URL + TCP driver (classic, but serverless functions open many connections); HTTP driver
(one HTTPS request per query, nothing to pool, no interactive transactions); 1.0 RC vs stable 0.45.
**Decision:** the Neon HTTP driver with the one direct URL already in Vercel: HTTP needs no pooler, so a
second (pooled) variable adds nothing yet. Pinned stable `drizzle-orm@0.45.4` and `drizzle-kit@0.31.11`
(ADR 0002 says pin; an RC can still break). Integration tests use the Neon `test` branch, never `dev`.
**Result:** the first migration creates `app_meta`; integration tests write, overwrite and read it.
**What I'd do at scale:** move transactional paths (sync push, outbox) to the WebSocket driver as planned.
`pnpm db:migrate` (drizzle-kit) already migrates over Neon's WebSocket pool inside a transaction; only the
test setup uses the HTTP migrator, which has no transaction, which is acceptable for a disposable test branch.
Upgrade to Drizzle 1.0 as its own chore once it is stable.

## 2026-12-18: Pinning Node 24 instead of the Active LTS 26
**As a user:** I want `pnpm dev` and deploy previews to behave the same on my machine, in CI and on Vercel.
**Problem:** Node 26 (Lithium) became Active LTS in October 2026, so the "current LTS" is 26, but this
machine has Node 24 and Vercel builds on Node 24.x.
**Options:** pin 26 and upgrade the local machine and Vercel (blocked until Vercel supports it); pin 24
(Maintenance LTS, still supported until April 2028) so every environment matches.
**Decision:** pin 24 in `.nvmrc`; upgrade to 26 later as a separate chore once Vercel supports it. Tech lead
call recorded in the T1 handoff.
**Result:** `pnpm lint` passes and `pnpm dev` serves the default page on Node v24.24.0 with pnpm 11.13.0.
**What I'd do at scale:** pin the Node major in one place (`.nvmrc` plus `engines`/CI) and bump it with a
scheduled chore, so runtime upgrades do not ride along with feature work.

## 2026-12-17: Why a modular monolith
**Problem:** a task app with sync, reminders, an API and integrations could be split into many services.
**Options:** microservices from day one vs one deployable app with strict module boundaries.
**Decision:** modular monolith (ADR 0001). One person, one database, free-tier hosting; microservices would add
network failures, deploy coordination and cost with no benefit at this scale.
**What I'd do at scale:** extract the reminder dispatcher and sync service first, since they have different
scaling and reliability needs from the UI.
