# 002: Sign-in, sessions and user settings, tasks

Each task is finishable in one agent session. Tick when merged.

Owners and reviewers follow `docs/WORKFLOW.md`, "Team and roles": every code task is reviewed by Claude Code
(review and fix), then Gemini Neon. For a task Claude Code wrote, its own pass is a self-check and Gemini Neon's
review is the only independent one. Review rule 4 (the human reads the diff) applies where marked.

Order of work: (T0, T1, T2, T5 in parallel) → T3 → T4 → (T6, T7, T8). T5 must be merged before T6 and T7 start.

- [x] **T0 [browser]: Google OAuth client and auth secrets**
  - Owner: Claude Code (tech lead, [browser])
  - Reviewers: the human runs the runbook's part F final check (no code diff)
  - Do: expand `docs/runbooks/001-cloud-setup.md` part F into numbered steps and commit it first. Then, in
    Google Cloud: create project `daybook`; OAuth consent screen, External, in Testing mode, with the owner as the
    only test user and scopes `openid`, `email`, `profile`; a Web OAuth client with redirect URIs
    `http://localhost:3000/api/auth/callback/google` and
    `https://daybook-nu-amber.vercel.app/api/auth/callback/google` (previews use production's callback, ADR 0006).
    The human copies the client secret into `.env.local` and into Vercel (Production and Preview). Generate
    `BETTER_AUTH_SECRET` separately for local, Preview and Production, and one `OAUTH_PROXY_SECRET` for Preview
    and Production only. Record the Vercel scope slug used in preview hostnames, and check that Vercel's Git fork
    protection is on.
  - Acceptance: client exists with exactly those two redirect URIs; every value is in `.env.local` or Vercel env
    and none is in chat, commits or logs; the scope slug is written in the runbook.
  - Test: the runbook's part F final check list passes.
  - Depends on: spec approved.

- [x] **T1: Production migrations in the Vercel build**
  - Owner: Claude Code
  - Reviewers: Claude Code (self-check), then Gemini Neon; the human reads the diff (rule 4: migration and deploy path)
  - Do: first check Neon `main` read-only: does `app_meta` exist, and does Drizzle's migrations table list
    `0000`? Record the result. Add `scripts/vercel-build.mts`, a pure `shouldMigrate(env)` function plus a runner
    that runs `pnpm db:migrate` then `pnpm build` for `VERCEL_ENV === "production"` and only `pnpm build`
    otherwise, stopping on the first failure. Add the `vercel-build` script and `vercel.json` with
    `"buildCommand": "pnpm vercel-build"`. Confirm in the Vercel docs that the build command override applies to
    the Next.js preset. Update ARCHITECTURE.md (migrations) and README (CI and deploys).
  - Acceptance: a preview build log shows no migration; after the merge, the production build log shows
    `drizzle-kit migrate` running before `next build`; `pnpm build` locally never migrates.
  - Test: unit tests for `shouldMigrate`; build logs checked and quoted in the STATUS handoff.
  - Depends on: spec approved.

- [x] **T2: UUIDv7 generator**
  - Owner: DeepSeek
  - Reviewers: Claude Code (review and fix), then Gemini Neon
  - Do: `src/lib/ids/uuidv7.ts` following RFC 9562: a 48-bit Unix millisecond timestamp, version 7, a 12-bit
    counter in `rand_a`, the variant bits, and 62 random bits in `rand_b`. Use only
    `globalThis.crypto.getRandomValues`: no Node imports, so it runs in the browser too. For a new millisecond,
    seed the counter randomly with its top bit clear. For the same millisecond, add one. If the counter
    overflows, move the stored timestamp on by 1 ms and reseed. If the clock goes backwards, keep the stored
    timestamp. Export `uuidv7()` and `createUuidV7Generator({ now, randomBytes })`. Output is lowercase with
    hyphens. Add a DEVLOG entry on why the ids are time-ordered.
  - Acceptance: the UUIDv7 unit cases in plan.md's Test strategy all pass; no new dependency.
  - Test: unit tests with an injected clock and random source.
  - Depends on: spec approved.

- [x] **T3: Better Auth with Google, auth and settings schema**
  - Owner: Claude Code
  - Reviewers: Claude Code (self-check), then Gemini Neon; the human reads the diff (rule 4: schema, migration, auth, secrets)
  - Do: install `better-auth` (pinned), checking the current docs first. Add `src/modules/auth` (schema, the
    `createAuth` factory and `auth`, `getSession`, `requireSession`, browser client) and the
    `/api/auth/[...all]` route. Configure: Drizzle adapter (`pg`, plural, `transaction: false`), `generateId`
    from T2, Google provider, `account.encryptOAuthTokens`, `nextCookies()` last. Add the `user_settings` table
    in `src/modules/settings/db/schema.ts`, with no service yet. Point `drizzle.config.ts` at both schema
    folders and generate migration `0001`; apply it to Neon `dev`. Add the new variables to `src/lib/env.ts` with
    per-environment rules, to `.env.example` and to the README. Update ARCHITECTURE.md (auth and settings modules,
    Better Auth's own queries as a scoping exception) and the AGENTS.md module list.
  - Acceptance: real Google sign-in on localhost creates one user, one account and one session with UUIDv7 ids,
    and a second sign-in creates no new user; tokens are stored encrypted; an expired or deleted session reads
    as signed out.
  - Test: integration tests with a test auth instance (`testUtils`) for session read, expiry, deletion, ids and
    token encryption; env unit tests.
  - Depends on: T0, T1, T2.

- [x] **T4: Tenant-isolation helper and signed-in test fixtures**
  - Owner: Claude Code
  - Reviewers: Claude Code (self-check), then Gemini Neon; the human reads the diff (rule 4: `userId` scoping)
  - Do: `src/test/auth.ts` (test auth instance with `testUtils`) and `src/test/tenancy.ts`. `createTestUsers(n)`
    inserts users into the test database. `describeIsolation(service, cases)` runs each case: user A seeds data,
    then user B calls the function, and it must return nothing or "not found" while A's data stays unchanged. It
    fails when an exported function of `service` has no case, which makes it the AGENTS.md "test helper that
    checks this". Add a Playwright fixture that creates a user and session in the app's database and injects
    the cookie. In CI, give the e2e job a random `BETTER_AUTH_SECRET` per run and placeholder Google values.
  - Acceptance: the helper fails a deliberately unscoped sample function and passes a scoped one; e2e can open a
    signed-in page without Google.
  - Test: the helper's own integration tests; one e2e test that uses the fixture.
  - Depends on: T3.

- [ ] **T5: UI design for sign-in, signed-in shell and settings**
  - Owner: Gemini Neon (design doc only)
  - Reviewers: Claude Code; the human approves the design
  - Do: `docs/specs/002-auth/ui.md`. Cover the signed-out landing with "Continue with Google" (the Google button
    follows Google's branding rules), the minimal signed-in shell at `/app` with sign-out, and `/app/settings`
    with a time zone picker and week start. Include every state (loading, error, saved, sign-in failed), copy and
    accessibility (keyboard, labels, focus, contrast). Keep the routes in spec.md, or propose a change first.
  - Acceptance: every screen and state that T6 and T7 build is specified.
  - Test: none (design doc).
  - Depends on: spec approved.

- [ ] **T6: Sign-in, sign-out and protected routes**
  - Owner: DeepSeek
  - Reviewers: Claude Code (review and fix), then Gemini Neon
  - Do: the signed-out landing at `/` and the signed-in shell at `/app`, per `ui.md`. Sign-in uses the auth
    client's Google sign-in with `callbackURL: "/app"`; sign-out deletes the session and returns to `/`.
    `src/app/app/layout.tsx` calls `requireSession()`. Extend `src/proxy.ts`: keep the `/debug` gate exactly as
    is, and redirect `/app` paths with no session cookie to `/`. The proxy never redirects `/`: a stale cookie
    would loop. `src/app/page.tsx` calls `getSession()` and redirects to `/app` only for a valid session.
  - Acceptance: the sign-in, sign-out and redirect criteria in spec.md hold; a stale session cookie (expired, or
    its row deleted) shows the signed-out landing with no redirect loop; the existing `/debug` e2e tests pass
    unchanged.
  - Test: e2e for the redirects both ways, for a stale cookie, and for sign-out (with T4's fixture); unit tests
    for the proxy's path decisions.
  - Depends on: T4, T5.

- [ ] **T7: User settings and time zone detection**
  - Owner: DeepSeek
  - Reviewers: Claude Code (review and fix), then Gemini Neon
  - Do: `src/modules/settings` domain and service on the existing `user_settings` table, with no schema change.
    `getSettings` returns `{ timeZone, weekStart, timeZoneStored }`, with the defaults (`UTC`, Monday) and
    `timeZoneStored: false` when no time zone is stored; the detector and the form (`ui.md`) need that flag. `saveDetectedTimeZone` is the single conditional
    upsert in plan.md. `updateSettings` is Zod-validated. Add the detector client component and the
    `detectTimeZone` action in the `/app` layout, and the `/app/settings` page and `saveSettings` action per
    `ui.md`. Every action checks the session first.
  - Acceptance: the settings and tenant isolation criteria in spec.md hold.
  - Test: unit tests for the domain; integration tests for the service; `describeIsolation` covering every
    service export; e2e for saving settings and for detection on the first load.
  - Depends on: T4, T5.

- [ ] **T8: Sign-in on previews through oAuthProxy**
  - Owner: Claude Code
  - Reviewers: Claude Code (self-check), then Gemini Neon; the human reads the diff (rule 4: auth and secrets)
  - Do: enable `oAuthProxy({ productionURL, secret: OAUTH_PROXY_SECRET })` on production and previews only. On
    previews, use a dynamic `baseURL` whose `allowedHosts` are exactly `VERCEL_BRANCH_URL` and `VERCEL_URL`. On
    production, trust only its own origin and `https://daybook-*-<scope>.vercel.app` (scope from T0): never
    `http://localhost:3000`, since local signs in directly, and never `*.vercel.app`. Check which host a preview
    is really opened at (see the risk in plan.md). Try a sign-in started from a foreign host and record the
    result. Add a DEVLOG entry on the shared-secret trade-off.
  - Acceptance: real Google sign-in works on a preview, and the user and session land in Neon `dev`, not `main`;
    a sign-in started from a host outside the pattern is refused; production sign-in still goes direct.
  - Test: unit tests for the per-environment auth options (origins, hosts, plugin on or off); manual preview and
    production sign-in recorded in STATUS.
  - Depends on: T0, T3.
