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
