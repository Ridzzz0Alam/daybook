# 002: Sign-in, sessions and user settings, plan

- **Status:** approved by human
- **Spec:** ./spec.md

## Approach

Better Auth runs inside the app with Google as its only provider. It keeps users, accounts and sessions in our
Postgres through the Drizzle adapter (`provider: "pg"`, plural table names, snake_case columns,
`transaction: false` because the Neon HTTP driver cannot run interactive transactions, ADR 0007). Every id comes
from our own UUIDv7 generator via `advanced.database.generateId`. Sessions are database rows behind a signed
HTTP-only cookie. The cookie cache stays off, so signing out or deleting a session takes effect on the next
request. Google tokens are stored encrypted (`account.encryptOAuthTokens: true`).

The auth instance is built by one factory, so a test-only instance can add Better Auth's `testUtils` plugin
without shipping it. Integration tests and Playwright use that instance to create users and signed session
cookies without going through Google.

Where sign-in can happen:

| Environment | Base URL | Google callback | Database |
|---|---|---|---|
| Local | `BETTER_AUTH_URL=http://localhost:3000` | `http://localhost:3000/api/auth/callback/google`, direct | Neon `dev` |
| Production | `BETTER_AUTH_URL=https://daybook-nu-amber.vercel.app` | production callback, direct | Neon `main` |
| Preview | from the request host, allowed only if it equals `VERCEL_BRANCH_URL` or `VERCEL_URL` | production's callback through oAuthProxy (ADR 0006) | Neon `dev` |

oAuthProxy runs only on production and previews, never locally. That keeps local development independent of
production and keeps `OAUTH_PROXY_SECRET` out of `.env.local`. Production trusts only this project's preview
hosts: `https://daybook-*-<scope>.vercel.app`, with the Vercel scope slug recorded in T0. It never trusts
`*.vercel.app`.

Settings live in their own `settings` module, with a `user_settings` table keyed by `user_id`. The table ships
in the same migration as the auth tables (T3), so T7 changes no schema. Time zone detection:

1. The signed-in layout (`src/app/app/layout.tsx`) reads the settings. When `time_zone` is null, it renders a
   small client component.
2. On mount, that component reads `Intl.DateTimeFormat().resolvedOptions().timeZone` and calls the server
   action `detectTimeZone(timeZone)` once.
3. The action checks the session, validates the value, and runs one statement:
   `insert ... on conflict (user_id) do update set time_zone = excluded.time_zone where user_settings.time_zone is null`.
   A stored value is never replaced, and two tabs racing give the same result. An invalid value stores nothing.
4. Reads fall back to `{ timeZone: "UTC", weekStart: 1 }` when there is no row, so no sign-in hook is needed and
   the auth module does not call the settings module.

Production migrations: a `vercel-build` script runs `pnpm db:migrate` and then `pnpm build` when
`VERCEL_ENV === "production"`, and only `pnpm build` otherwise. `vercel.json` sets the build command to
`pnpm vercel-build`. `pnpm build` itself never migrates (ADR 0005).

`src/proxy.ts` keeps one `proxy` function with two branches: the existing `/debug` gate, unchanged, and an
optimistic redirect for `/app` that checks only whether a session cookie exists (`getSessionCookie`). It never
redirects `/` itself. An expired or deleted session still leaves a cookie behind, so a cookie-based `/` → `/app`
redirect would loop with `requireSession()` sending `/app` back to `/`. Instead, `src/app/page.tsx` calls
`getSession()` on the server and redirects to `/app` only for a valid session. Every real check is on the server.

## Modules and files affected

- `src/lib/ids/uuidv7.ts` (+ test): `uuidv7()` and `createUuidV7Generator({ now, randomBytes })` for tests.
- `src/modules/auth/`
  - `db/schema.ts`: `users`, `sessions`, `accounts`, `verifications`.
  - `service/auth.ts`: `createAuth(extraPlugins)` and the app's `auth`; `getSession()`, `requireSession()`
    returning `{ userId }` or redirecting to `/`.
  - `client.ts`: browser auth client (`createAuthClient` from `better-auth/react`).
- `src/modules/settings/`
  - `domain/settings.ts`: `Settings`, `WeekStart`, `isValidTimeZone()`, defaults.
  - `db/schema.ts`: `user_settings`; `db/queries.ts`.
  - `service/settings.ts`: `getSettings(userId)`, `updateSettings(userId, input)`, `saveDetectedTimeZone(userId, timeZone)`.
- `src/app/api/auth/[...all]/route.ts`: `toNextJsHandler(auth)`.
- `src/app/page.tsx` (signed-out landing), `src/app/app/layout.tsx`, `src/app/app/page.tsx`,
  `src/app/app/settings/page.tsx` and its actions.
- `src/proxy.ts`: `/app` redirect added; `/debug` gate kept.
- `src/lib/env.ts`, `.env.example`: new variables (below), required per environment.
- `drizzle.config.ts`: `schema` becomes an array (`src/lib/db/schema.ts`, `src/modules/*/db/schema.ts`).
- `scripts/vercel-build.mts`, `vercel.json`, `package.json` (`vercel-build`).
- `src/test/tenancy.ts`: two-user helper; `src/test/auth.ts`: test auth instance with `testUtils`.
- `e2e/`: signed-in fixture (storage state with a session cookie); auth redirect tests.
- `.github/workflows/ci.yml`: e2e gets `BETTER_AUTH_SECRET` (random per run), `BETTER_AUTH_URL`, placeholder
  Google values (Google is never called in tests).
- Docs: `ARCHITECTURE.md` (auth and settings modules, Better Auth's own queries as the second exception to
  `userId` scoping, next to `app_meta`), `AGENTS.md` module list (`settings`), `README.md`, runbook part F.

New environment variables:

| Variable | Local | Preview | Production |
|---|---|---|---|
| `BETTER_AUTH_SECRET` | own value | own value | own value |
| `BETTER_AUTH_URL` | `http://localhost:3000` | not set (derived from the host) | production URL |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | same client | same client | same client |
| `OAUTH_PROXY_SECRET` | not set | same value as production | same value as preview |

## Data changes

One migration, `0001`, adding tables only (expand only, safe before any code uses it):

- `users`: `id uuid pk`, `name text not null`, `email text not null unique`, `email_verified boolean not null
  default false`, `image text`, `created_at`, `updated_at timestamptz not null`.
- `sessions`: `id uuid pk`, `user_id uuid not null references users on delete cascade`, `token text not null
  unique`, `expires_at timestamptz not null`, `ip_address text`, `user_agent text`, timestamps; index `(user_id)`.
- `accounts`: `id uuid pk`, `user_id` (as above), `account_id text not null`, `provider_id text not null`,
  encrypted `access_token`, `refresh_token`, `id_token`, their `*_expires_at`, `scope`, `password`, timestamps;
  unique `(provider_id, account_id)`, index `(user_id)`.
- `verifications`: `id uuid pk`, `identifier text not null`, `value text not null`, `expires_at`, timestamps;
  index `(identifier)`.
- `user_settings`: `user_id uuid pk references users on delete cascade`, `time_zone text null`, `week_start
  smallint not null default 1 check (week_start in (0, 1, 6))` (0 Sunday, 1 Monday, 6 Saturday, as `Date#getDay`),
  timestamps.

Before writing the schema, T3 compares the auth columns with what the Better Auth CLI generates for the installed
version, and keeps the CLI's fields with our snake_case names. `user_settings` has no `id` of its own: it is one
row per user, so `user_id` is the key.

## API changes

- `/api/auth/*`: Better Auth's handler (Google sign-in, callback, session, sign-out, oAuthProxy callback). It is
  an internal web flow, not a public API, so `contracts/` does not change. The native token flow in
  `contracts/auth-native.md` stays Phase 7.
- Server actions `detectTimeZone`, `saveSettings`: internal, Zod-validated, session-checked.

## System design concepts used

- **OAuth 2.0 / OpenID Connect** authorization code flow with Google, with state checked by Better Auth.
- **Session cookies vs tokens:** server-side sessions that can be revoked at once, against stateless JWTs (no
  revocation without a deny list). Tokens come in Phase 7, for clients that cannot hold cookies.
- **CSRF:** `SameSite=Lax` cookies, Better Auth's `Origin` check against `trustedOrigins`, and Next.js's origin
  check on server actions.
- **Tenant isolation:** every service function takes `userId`, proven by a reusable two-user test helper.
- **Time-ordered ids:** UUIDv7 keeps B-tree inserts local, can be made offline (Phase 4), and sorts by creation.
- **Idempotent, race-safe writes:** the conditional upsert for the detected time zone.
- **Migrations in the deploy pipeline** with expand/contract (ADR 0005).

## Risks and edge cases

- **Google consent screen in testing mode:** only listed test users can sign in, and testing-mode refresh tokens
  expire after 7 days. We only need identity, so this is fine for a single-owner app.
- **Preview host forms:** a preview can be opened at its branch URL or its deployment URL. Vercel documents that
  `VERCEL_URL` cannot be used with Standard Deployment Protection, so T8 checks which host the browser really
  uses and allows exactly those.
- **The first production migration** can meet a database that was set up by hand. T1 first checks, read-only,
  whether `app_meta` and Drizzle's migrations table exist on Neon `main`.
- **No transactions:** if creating the user succeeds and a later Better Auth write fails, a user row can exist
  without a session. The next sign-in finds the account and goes on, so the effect is only a retry.
- **Browser time zone values** can be aliases (`Asia/Calcutta`) or missing. Validation accepts anything
  `Intl.DateTimeFormat` accepts, except bare offsets such as `+05:30`, and stores it as received. A missing or invalid value stores nothing, and the
  user picks one in settings.
- **Clock going backwards or many ids in one millisecond:** the generator never goes backwards (see Test strategy).
- **`/app` route name:** if Gemini Neon's `ui.md` proposes other paths, the spec changes first.

## Test strategy

- **Unit:**
  - UUIDv7: format, version and variant bits, embedded timestamp.
  - UUIDv7 ordering: strictly increasing for 10,000 ids in one millisecond; counter overflow moves the
    timestamp on by 1 ms; still increasing when the clock goes backwards; text order equals byte order.
  - `isValidTimeZone`, week start parsing, settings defaults.
  - `vercel-build` decision function (`production` migrates; `preview`, `development` and unset do not).
  - Environment rules per environment.
- **Integration (Neon `test`):**
  - Auth instance: create a user and session with test utilities; `getSession` accepts it; it rejects an
    expired or deleted session; users get UUIDv7 ids; Google tokens are stored encrypted.
  - Settings: defaults with no row; detect saves once and never replaces; update validates.
  - Two-user isolation for every settings service export.
- **E2E (Playwright):**
  - Signed out, `/app` and `/app/settings` redirect to `/`.
  - Signed in through an injected session cookie, `/` goes to `/app`; sign-out returns to `/`.
  - The settings page saves; the time zone is detected on the first load.
  - The existing `/debug` 404 tests still pass.
- **Manual, recorded in STATUS:** real Google sign-in on localhost, production and one preview.

## ADRs

- Uses 0001 (modular monolith) and 0002 (Better Auth).
- Adds 0005 (production migrations in the Vercel build), 0006 (preview sign-in through oAuthProxy) and
  0007 (database driver and transactions), accepted by the human on 2026-12-19.
