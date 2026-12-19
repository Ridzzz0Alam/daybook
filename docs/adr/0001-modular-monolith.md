# 0001: Modular monolith

- **Status:** accepted
- **Date:** 2026-12-17
- **Deciders:** owner, Claude Opus 5.5 (draft)

## Context

The app has several distinct concerns (tasks, sync, reminders, public API, integrations). It is built and run by
one person on free tiers, and must be explainable in interviews.

## Options considered

1. **Microservices:** independent deploys and scaling; but network failure modes, distributed transactions,
   more infrastructure and cost, and much slower development for one person.
2. **Unstructured monolith:** fastest start; but modules tangle and nothing can be extracted later.
3. **Modular monolith:** one Next.js deployable with domain modules that only communicate through service
   interfaces and own their own tables.

## Decision

Modular monolith (option 3), with boundaries enforced by folder structure, lint rules on imports, and review.

## Consequences

- One deploy, one database, local transactions (needed by the outbox pattern).
- Discipline is required: a module never imports another module's `db/` code, except table objects in
  `db/schema.ts` for foreign keys (ADR 0008).
- Long-running work (reminder dispatch) must fit serverless limits; it runs as short, frequent batches.

## What would change our mind

The dispatcher or sync needing independent scaling, or serverless time limits blocking batch work.
Extract those modules first.
