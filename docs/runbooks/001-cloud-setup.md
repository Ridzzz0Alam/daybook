# Runbook 001: Cloud setup with Claude Code + Chrome

For spec 001 task T0 (parts A to D) and T7 (part E), and spec 002 task T0 (part F). Parts G and H are for later phases.
Claude Code does the clicking through the Claude in Chrome extension; the human stays at the keyboard for
sign-ins, terms and anything security-sensitive.

## Before you start (human, once)

1. Install the Claude in Chrome extension and sign it in to the **same claude.ai account and organization** as
   Claude Code (check with `/status` in Claude Code).
2. In Chrome, sign in to GitHub, Neon, Vercel and Better Stack. Claude uses your existing sessions and pauses at
   any login page or CAPTCHA for you to handle.
3. Install the CLIs: `gh`, `vercel`, `neonctl` (Neon CLI), and run each one's login command yourself.
4. From the repo folder, start Claude Code with Chrome:

   ```bash
   claude --chrome
   ```

5. Give Claude this prompt:

   ```
   Follow docs/runbooks/001-cloud-setup.md parts A to D. Use the CLI when a step can be done there and Chrome
   only for dashboard-only steps. Stop and ask me before anything not listed in the runbook, before accepting
   any terms, and whenever a page asks for payment details. Report each part's result before moving on.
   ```

## Rules for secrets (read this, Claude)

Anything you read on a page or in command output ends up in the conversation. So:

- **Pipe secrets, don't print them.** Send CLI output straight into the destination, for example
  `neonctl connection-string ... | gh secret set TEST_DATABASE_URL`, or append to `.env.local` with command
  substitution. Never `echo` or `cat` a secret.
- **Dashboard-only secrets** (shown once on a page): stop and ask the human to copy the value into `.env.local`
  or the Vercel env var form themselves.
- Public values (Better Stack/Sentry browser DSN, OAuth client ID) may be handled directly.
- Confirm `.env.local` is listed in `.gitignore` before writing to it.

Command flags change between CLI versions. Run `<cli> --help` for the exact syntax before each step.

## A. GitHub

1. Create repo `daybook` under whichever GitHub account or organisation you choose (public is recommended: free Actions minutes and portfolio visibility; ask the human).
   CLI: `gh repo create`.
2. Protect `main`: block force-pushes and deletion (no pull requests in this repo; passing status checks are added after T6; revisit
   then). CLI: `gh api` on the branch protection endpoint, or **Settings → Branches** in Chrome.
3. Turn on Dependabot alerts and secret scanning (**Settings → Code security**).

Done when: `gh repo view` shows the repo and a force-push to `main` is rejected.

## B. Neon

1. Create project `daybook` in the region closest to the Vercel deployment region (for Budapest, an EU
   Frankfurt region). CLI: `neonctl projects create`.
2. Create branches `dev` (local development) and `test` (CI). The default branch is production.
3. Write the `dev` connection string into `.env.local` as `DATABASE_URL` without printing it.
4. Store the `test` connection string as GitHub secret `TEST_DATABASE_URL` by piping it into `gh secret set`.

Done when: `.env.local` has `DATABASE_URL`, `gh secret list` shows `TEST_DATABASE_URL`, and no connection
string appeared in the conversation.

## C. Vercel

1. Import the GitHub repo as a Vercel project (Chrome: **Add New → Project**), framework Next.js, on the
   Hobby plan. Or `vercel link` from the repo.
2. Check whether Vercel's Neon integration can link the existing Neon project and manage `DATABASE_URL` per
   environment. If yes, ask the human before installing it. If not, add env vars by piping into `vercel env add`:
   production → Neon default branch, preview → `dev` branch (or per-branch Neon branches later).
3. Confirm preview deployments are on for every pushed branch and production deploys from `main`.

Done when: `vercel env ls` lists `DATABASE_URL` for production and preview.

## D. Better Stack (errors and logs)

1. Human creates the free Better Stack account if it does not exist yet.
2. Create an error-tracking application for a Next.js / JavaScript project and copy its Sentry-compatible DSN.
3. Add `NEXT_PUBLIC_SENTRY_DSN` and `SENTRY_DSN` to `.env.local`, `.env.example` (name only) and Vercel env.
4. Create a log source for the app (used in Phase 10; note its token name in `.env.example`, value via the
   human).

Done when: the DSN is in `.env.local` and Vercel, and `.env.example` lists the variable names.

## E. After the first production deploy (task T7)

1. Create a Better Stack uptime monitor on `https://<production-domain>/api/health/live`, checking every 3 minutes, alerting by email. It does not ask the database, so
   Neon can sleep (after 5 minutes without a query; the free plan has 100 CU-hours a month). `.github/workflows/database-check.yml` asks `/api/health`, with the database, every
   6 hours. Better Stack cannot do that: its longest interval is 30 minutes. GitHub switches the schedule off after 60 days without activity in the repository.
2. Trigger a test error from a server route and from the browser; confirm both appear in Better Stack.
3. If browser errors do not appear, apply the fallback in ADR 0004 using the existing Sentry project.

## F. Google OAuth client and auth secrets (spec 002, task T0)

Background: ADR 0006 and `docs/specs/002-auth/plan.md`. Only two redirect URIs are registered, localhost and
production: previews sign in through production's callback (oAuthProxy), so they need no URI of their own.

1. **Google Cloud project.** In Chrome, open the Google Cloud console (the human signs in and accepts any terms).
   Create a project named `daybook` (created 2026-12-19: ID `daybook-518210`, no organization). No billing account: the OAuth client is free, and if any page asks for
   billing or payment, stop and ask the human.
   - Billing (2026-12-19): the project had been linked to the owner's existing billing account. With the human's yes,
     Claude disabled billing for `daybook-518210` only (Billing → Account management → project row → Disable
     billing). To check: opening Billing for the project should no longer land on a billing account.
2. **Consent screen.** Open **Google Auth Platform** (APIs & Services → OAuth consent screen):
   - App name `Daybook`, user support e-mail and developer contact: the owner's address (the human picks it).
   - Audience **External**, publishing status **Testing**. Test users: the owner's Google account, plus any accounts the owner chooses.
     (2026-12-19: the owner and two more accounts the owner added on purpose; addresses not recorded here.)
     If **Add users** does not save when Claude tries it, the human adds them.
   - Data access (scopes): `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`. No other scopes.
   - No logo, no app domain links: those trigger Google's verification and are not needed in Testing.
3. **OAuth client.** **Clients → Create client**, type **Web application**, name `daybook-web`:
   - Authorised JavaScript origins: none (Better Auth uses the server-side redirect flow).
   - Authorised redirect URIs, exactly these two:
     `http://localhost:3000/api/auth/callback/google` and
     `https://daybook-nu-amber.vercel.app/api/auth/callback/google`.
4. **Client ID and secret.** The client ID is public: Claude may write it to `.env.local` and the Vercel form as
   `GOOGLE_CLIENT_ID`. The client secret is shown in the dashboard: **the human copies it** into `.env.local` and
   into Vercel as `GOOGLE_CLIENT_SECRET` (Production and Preview). Claude never reads it off the page.
5. **Generated secrets.** Make each value with `openssl rand -base64 32` and never print it:
   - `BETTER_AUTH_SECRET`: a different value for local, Preview and Production. The local one goes straight into
     `.env.local` by command substitution.
   - `OAUTH_PROXY_SECRET`: one value shared by Preview and Production, never in `.env.local`.
   - For Vercel: with the Vercel CLI linked, pipe each value into `vercel env add <NAME> <environment>`.
     Without it, write the values to a file outside the repo without printing them; the human pastes them into
     **Vercel → Settings → Environment Variables** and then deletes the file.
6. **`BETTER_AUTH_URL`.** `.env.local`: `http://localhost:3000`. Vercel Production:
   `https://daybook-nu-amber.vercel.app`. Not set for Preview (previews derive it from their host, T8).
7. **Vercel scope slug.** Open any preview deployment of the project and read its hostname
   (`daybook-<hash>-<scope>.vercel.app`, `daybook-git-<branch>-<scope>.vercel.app`). Record `<scope>` here:
   - Scope slug: `ridzzz0alams-projects` (checked 2026-12-19: the branch preview
     `daybook-git-chore-002-t0-google-oauth-ridzzz0alams-projects.vercel.app` exists). Previews are behind
     Vercel Authentication (a request without a Vercel login redirects to `vercel.com/sso-api`); T8 must allow for it.
8. **Fork protection.** Vercel → project → Settings → Git: check that Git fork protection is on (code from forks
   needs authorisation before it is deployed). Record the result here.
   - Result (2026-12-19): on. The setting is under **Settings → Security → Git Fork Protection** (not Settings →
     Git). Previews also have Vercel Authentication (Standard Protection) under **Deployment Protection**.

Final check (end of part F):

- [ ] The OAuth client lists exactly the two redirect URIs above; the consent screen is External and in Testing,
      with the owner (and only accounts the owner chose) as test users.
- [ ] `.env.local` has `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and
      no `OAUTH_PROXY_SECRET`.
- [ ] Vercel Production has `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`,
      `OAUTH_PROXY_SECRET`; Preview has the same except `BETTER_AUTH_URL`. The three `BETTER_AUTH_SECRET` values
      differ; the two `OAUTH_PROXY_SECRET` values match.
- [ ] The scope slug and the fork protection result are written above.
- [ ] No secret value appeared in the conversation, a commit or a log; no billing account was created.

## Later phases (outline, expand when the phase starts)

- **G. Cloudflare (Phases 5 and 8):** R2 bucket, API token scoped to that bucket, Worker with a cron trigger,
  Email Routing for the email-to-task address.
- **H. Resend (Phase 5):** API key with send-only permission; domain verification only if a custom domain is bought.

## Final check (end of part D)

- [ ] `git status` shows no `.env.local`
- [ ] `.env.example` lists every variable name, no values
- [ ] GitHub, Neon, Vercel and Better Stack each show the resource named above
- [ ] Nothing paid was created; every service is on its free plan
- [ ] Handoff entry added to `docs/STATUS.md` listing what was created
