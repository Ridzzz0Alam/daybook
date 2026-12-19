# 002: Sign-in, sessions and user settings, spec

- **Status:** approved
- **Phase:** 1, Auth and multi-tenancy

## Problem

Daybook has no users yet. Phase 2 starts storing tasks, and every row must belong to someone: only the person who
signed in may see or change their data. Dates and reminders also need to know the user's time zone and which day
their week starts on, without asking them to set it up first.

## User stories

- As a user, I want to sign in with my Google account, so that I have no password to manage.
- As a user, I want to stay signed in between visits and to sign out on a shared computer.
- As a user, I want the app to know my time zone without me setting it, and to change it and my week start.
- As the developer, I want tests that prove one user can never read or change another user's data.
- As the developer, I want to sign in on a Vercel preview, so that I can try changes behind sign-in before merging.
- As the developer, I want schema changes to reach production with the deploy that needs them, never by hand.

## Acceptance criteria

### Sign-in and sessions

- [ ] Signed out, `/` offers "Continue with Google". Finishing Google sign-in the first time creates a user, a
      Google account link and a session, and lands on `/app`.
- [ ] Signing in again with the same Google account reuses that user: no second user or account row.
- [ ] The session is a database row plus an HTTP-only, `SameSite=Lax` cookie, `Secure` on production and previews.
      An expired or deleted session is treated as signed out.
- [ ] Signing out deletes the session row, clears the cookie and returns to `/`.
- [ ] Signed out, every `/app` path redirects to `/`; signed in, `/` redirects to `/app`. Every `/app` page and
      server action checks the session on the server; the cookie check in `src/proxy.ts` is only an early redirect
      for `/app`, and `/` decides on the server. A stale cookie (expired or deleted session) shows the signed-out
      landing, with no redirect loop.
- [ ] `src/proxy.ts` keeps answering 404 for `/debug/*` and `/api/debug/*` unless `ERROR_TEST_ENABLED` is `"true"`;
      the existing e2e tests for this pass unchanged.
- [ ] A sign-in or sign-out request whose `Origin` is not trusted is rejected (CSRF).
- [ ] Google OAuth tokens stored for an account are encrypted at rest.

### Ids

- [ ] Every row id in the new tables is a UUIDv7 from `src/lib/ids/uuidv7.ts`. Ids made in the same millisecond
      still sort in creation order, as text and as Postgres `uuid`. The generator uses only Web Crypto, so the
      browser client in Phase 4 can reuse it.

### Settings

- [ ] On the first signed-in page load with no stored time zone, the browser's IANA time zone is saved. It never
      replaces a time zone already stored (detected or chosen), including when two tabs load at once.
- [ ] Until a time zone is stored, the app treats the user's time zone as `UTC`.
- [ ] `/app/settings` lets the user pick any IANA time zone and a week start of Sunday, Monday or Saturday
      (default Monday). An invalid value is rejected with a message and nothing is stored.

### Tenant isolation

- [ ] Every settings service function takes `userId`. A two-user integration test shows user B can neither read
      nor change user A's settings, and fails when a settings service function has no isolation case.
      Later modules reuse the same helper.

### Preview and production

- [ ] Sign-in works on localhost, on production, and on a Vercel preview of this project, which signs in through
      production's Google callback (oAuthProxy). A host that is not this project's preview is refused.
- [ ] Preview users and sessions live in the preview's database (Neon `dev`), never in production.
- [ ] A production deploy applies pending migrations before it builds. A failed migration fails the deploy and
      the previous deployment keeps serving. Local `pnpm build` and preview builds never migrate.

## Out of scope

- Email and password, magic links, other providers, account linking between providers.
- Tokens for the native apps and the list of signed-in devices (Phase 7, `contracts/auth-native.md`).
- Personal access tokens for the public API (Phase 7).
- Postgres row-level security (stretch goal, not in this spec).
- Account deletion and data export.
- Switching the database driver for transactions (Phase 2, ADR 0007).
- Showing dates in the chosen time zone or week start: nothing displays dates yet (Phase 3).

## Open questions

- None. Decided by the human on 2026-12-19: production migrations in the Vercel production build (ADR 0005);
  preview sign-in through oAuthProxy with origins limited to this project's previews (ADR 0006); a custom
  UUIDv7 generator on Web Crypto; Neon HTTP kept for Phase 1, driver switch in Phase 2 (ADR 0007); the
  settings table ships in the auth migration (T3).
