# 0016: A database in each CI job, and no second run on `main`

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** owner, Claude Opus 5.6 (draft)

## Context

CI and the tests on our own machines shared one database, the Neon branch `test` in Frankfurt. GitHub's machines are about 130 ms away from it, and a test makes dozens
of round trips. A run took about 20 minutes. Runs had to wait for each other, and a migration on one branch could break the tests of all others. After a merge, `main`
ran the same tests on the same files again, for about 16 minutes more.

## Options considered

1. **Keep it, with more machines.** The distance stays, and so does the shared schema.
2. **A Neon branch for each run.** The real thing, and separate. Cons: as far away, and the free plan has only so many branches.
3. **Postgres in the CI job.** Next to the tests, empty, gone with the job. Cons: not Neon itself.

## Decision

Option 3, with the version of Neon (18.7) and its text order (`C.UTF-8`, builtin provider). As the jobs share nothing, the browser tests no longer wait for the others.

What could differ on Neon is checked there on every push to `main`: all migrations, the text search, the choice of indexes, transactions.

On `main`, the tests are left out if a run that passed had the same files, except for `docs/`. The job "Tested before?" finds that run. If `main` has anything else, everything runs.

## Consequences

- Branches can change the schema at the same time, and several can be tested at once.
- A problem that only Neon has shows after the merge, not before it.
- When Neon gets a new version of Postgres, the image in `ci.yml` has to follow.
- A slow network is no longer part of the tests. The e2e tests that need one delay the requests themselves.

## What would change our mind

A failure in production that Neon would have shown and our image did not.
