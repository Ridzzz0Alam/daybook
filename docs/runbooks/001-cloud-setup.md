# Runbook 001: Cloud setup with Claude Code + Chrome

For spec 001 task T0 (parts A to D) and T7 (part E). Parts F to H are for later phases.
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

1. Create a Better Stack uptime monitor on `https://<production-domain>/api/health`, checking every 3 minutes,
   alerting by email.
2. Trigger a test error from a server route and from the browser; confirm both appear in Better Stack.
3. If browser errors do not appear, apply the fallback in ADR 0004 using the existing Sentry project.

## Later phases (outline, expand when the phase starts)

- **F. Google Cloud (Phase 1):** create a project, configure the OAuth consent screen in testing mode with the
  owner as test user, create a Web OAuth client with redirect URIs for localhost, preview and production.
  The client secret is shown in the dashboard: the human copies it.
- **G. Cloudflare (Phases 5 and 8):** R2 bucket, API token scoped to that bucket, Worker with a cron trigger,
  Email Routing for the email-to-task address.
- **H. Resend (Phase 5):** API key with send-only permission; domain verification only if a custom domain is bought.

## Final check (end of part D)

- [ ] `git status` shows no `.env.local`
- [ ] `.env.example` lists every variable name, no values
- [ ] GitHub, Neon, Vercel and Better Stack each show the resource named above
- [ ] Nothing paid was created; every service is on its free plan
- [ ] Handoff entry added to `docs/STATUS.md` listing what was created
