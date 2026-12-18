# 0004: Error tracking, logs and uptime

- **Status:** accepted
- **Date:** 2026-12-17
- **Deciders:** owner, Claude Opus 5.5 (draft)

## Context

Need free error tracking for server and browser, plus logs and uptime checks for Phase 10. A Sentry account already
exists. Datadog was considered because "it has a free plan".

## Options considered

1. **Datadog:** its free plan is infrastructure monitoring (up to 5 hosts, 1-day retention), which does not fit a
   serverless Vercel app; error tracking is a paid product or a 14-day trial. Rejected.
2. **Sentry Developer (free):** best-known tool; 5,000 errors/month, one user. Errors only; logs and uptime need
   other tools.
3. **Better Stack (free):** 100,000 exceptions/month, 3 GB logs, uptime monitors in one place, and it accepts the
   Sentry SDK, so the app code is identical to option 2. Smaller community; its own docs describe browser error
   support as partial, to be verified.
4. **PostHog (free):** 100,000 exceptions/month plus product analytics, session replay and feature flags; uses its
   own SDK. Strong if analytics and feature flags are wanted later.
5. **GlitchTip:** open source, Sentry SDK compatible; hosted free tier is small (1,000 events/month), self-hosting
   needs a server.

## Decision

Use the **Sentry SDK** in the app (vendor-neutral code) and send events to **Better Stack**. Use Better Stack for
logs and uptime too.

## Consequences

- Switching vendor is a DSN change, not a code change. Good interview point: "I kept instrumentation separate
  from the vendor."
- One dashboard for errors, logs and uptime on a free tier.

## Fallback and what would change our mind

If browser errors do not arrive reliably in Better Stack (checked in spec 001, T7), point the browser SDK at the
existing free Sentry project and keep Better Stack for server errors, logs and uptime. Revisit PostHog if product
analytics or feature flags become a phase goal.
