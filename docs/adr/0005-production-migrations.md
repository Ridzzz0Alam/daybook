# 0005: Production migrations run in the Vercel production build

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** owner, Claude Opus 5.5 (draft)

## Context

Migrations are generated into `drizzle/` and applied with `pnpm db:migrate` (drizzle-kit). Neon `dev` and
`test` are migrated by developers and by the test setup, but nothing migrates Neon `main` (production). Phase 1
adds the first real tables, and from then on a deploy whose code needs a new column must not go live before that
column exists. Constraints: Vercel Hobby, one developer, no manual production steps.

## Options considered

1. **Run the migration in the Vercel build for production only.** A `vercel-build` script runs
   `pnpm db:migrate` and then `pnpm build` when `VERCEL_ENV === "production"`. If the migration fails, the build
   fails and the previous deployment keeps serving. Hobby runs one build at a time, so two migrations never run
   at once. Cons: the build needs the production `DATABASE_URL`, which it already has. The migration also runs
   before the new code is live, while the old code still serves.
2. **A GitHub Actions job on pushes to `main`.** Cons: it runs next to Vercel's deploy with nothing ordering
   them, so new code can go live before its migration, and it needs another copy of the production secret.
3. **By hand from a laptop.** Easy to forget, and not repeatable. Rejected.

## Decision

Option 1. `scripts/vercel-build.mts` decides from `VERCEL_ENV`, and `vercel.json` sets the build command to
`pnpm vercel-build`. `pnpm build` stays pure, so local builds, CI e2e builds and preview builds never migrate.
Previews use Neon `dev`, which the developer migrates while working on the branch.

## Consequences

- **Expand/contract is required, not optional.** A migration runs while the previous deployment still serves
  traffic, and a Vercel instant rollback restores old code without undoing the schema. Every migration must
  therefore work with the code currently in production:
  - **Expand:** add tables, nullable columns, or columns with defaults, plus new indexes, in one deploy.
  - **Migrate:** backfill, and switch the code to the new shape.
  - **Contract:** drop old columns or constraints in a later deploy, once no live or rollback-target code uses them.
  - A rename is an add, then a copy, then a drop across deploys. A migration is never edited after it is applied.
- A failed migration blocks the deploy instead of breaking production. Drizzle-kit applies migrations in a
  transaction, so a failure leaves no half-applied migration.
- Long migrations add to build time. Hobby's build limit is far above anything this app needs.

## What would change our mind

Migrations that take minutes (large backfills), more than one deployable reading the same database, or moving
off Vercel. Any of these would mean a separate migration job that the deploy waits for.
