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

## 2026-12-17: Why a modular monolith
**Problem:** a task app with sync, reminders, an API and integrations could be split into many services.
**Options:** microservices from day one vs one deployable app with strict module boundaries.
**Decision:** modular monolith (ADR 0001). One person, one database, free-tier hosting; microservices would add
network failures, deploy coordination and cost with no benefit at this scale.
**What I'd do at scale:** extract the reminder dispatcher and sync service first, since they have different
scaling and reliability needs from the UI.
