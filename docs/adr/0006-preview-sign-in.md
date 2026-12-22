# 0006: Sign-in on Vercel previews through Better Auth's oAuthProxy

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** owner, Claude Opus 5.5 (draft)

## Context

Google accepts only exact redirect URIs, with no wildcards. Every Vercel preview gets a new hostname, so a
preview cannot be registered as a Google callback. From Phase 2 on, almost every change sits behind sign-in, so
a preview without sign-in can show very little.

## Options considered

1. **Sign-in on localhost and production only.** Every environment keeps its own secrets and nothing is shared.
   Cons: previews can only show signed-out pages, and every signed-in change waits for a local run or a merge.
2. **Better Auth's oAuthProxy plugin.** A preview starts sign-in, and Google sends the user back to production's
   registered callback. Production exchanges the code and returns the profile, encrypted, to the preview, which
   creates the user and session in its own database (Neon `dev`). Cons: production and previews must share
   `OAUTH_PROXY_SECRET`, and anyone holding it can assert a Google identity to every participating deployment,
   production included. Production must also trust preview origins.
3. **A fixed preview domain per branch, registered in Google.** Needs a domain we do not own and a Google client
   edit per branch. Rejected.

## Decision

Option 2, kept as narrow as the plugin allows:

- The plugin runs on production and previews only. Local development signs in directly with a localhost
  callback and never holds `OAUTH_PROXY_SECRET`.
- Production trusts only this project's preview hostnames, `https://daybook-*-<scope>.vercel.app`, with the
  Vercel scope slug recorded in the runbook. It never trusts `*.vercel.app`.
- A preview accepts only its own hosts, exactly `VERCEL_BRANCH_URL` and `VERCEL_URL`, as its base URL.
- `OAUTH_PROXY_SECRET` is its own value, not `BETTER_AUTH_SECRET`, which stays different in every environment.

## Consequences

- **The shared secret is the trade-off.** Its value is in production's and previews' environment, and any code
  deployed as a preview can read it. That is acceptable here because only the owner pushes to this repo, and
  Vercel's Git fork protection stays on, so code from a fork never runs as a preview. If it leaks, rotate it in
  Vercel for Preview and Production together; until then, an attacker could sign in as any Google identity on
  participating deployments.
- **Pattern residue.** `daybook-*-<scope>.vercel.app` could match a hostname that another Vercel account gets by
  choosing a matching project name. Such a host would receive only a payload encrypted with the proxy secret, and
  previews only ever reach Neon `dev`, never production data. T8 tests a sign-in started from a foreign host and
  records the result.
- **Clarification (2026-12-22, T8, from the Better Auth 1.7.30 source and our tests).** The hostname pattern is not
  what stops a foreign host from using production's callback. That callback never compares the preview's host with
  `trustedOrigins`: it accepts any sign-in state it can decrypt with `OAUTH_PROXY_SECRET`. The secret is the barrier,
  and a holder of it can have a profile sent to any host. The pattern only decides which origins production accepts in
  requests made to itself, for example from its other Vercel URLs. We keep it because Better Auth's docs ask for it
  and a later version may check it. The decision above is unchanged.
- Preview users and sessions live in `dev`, so production holds only real production sign-ins.
- If a Daybook app later needs more than the owner's account, or outside contributors push code that gets
  previewed, this decision must be revisited.

## What would change our mind

Outside contributors whose code is deployed as previews, any sign that the proxy secret leaked, or Better Auth
removing or changing the plugin. Each would send us back to option 1 (previews signed out).
