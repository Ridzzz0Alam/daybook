# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-19 (UTC)
- **Task:** 002-T0 [browser], Google OAuth client and auth secrets, from docs/specs/002-auth/tasks.md
- **Branch:** chore/002-t0-google-oauth
- **Why paused:** the human is starting a new context window
- **Done (runbook part F, docs/runbooks/001-cloud-setup.md):**
  - Step 1: Google Cloud project `daybook`, ID `daybook-518210`, no organization.
  - Step 2: consent screen: app `Daybook`, External, Testing; scopes `openid`, `userinfo.email`,
    `userinfo.profile` saved.
  - Step 3: OAuth client `daybook-web` (client ID `46763772839-gteg4jvu0ve8prmb59b2l4jr4ho801to.apps.googleusercontent.com`,
    public), two redirect URIs (localhost and production callback), no JavaScript origins.
  - Steps 4 to 6: `.env.local` has `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID` (matches the
    client), `GOOGLE_CLIENT_SECRET`, and no `OAUTH_PROXY_SECRET` (checked by name only). Vercel, checked in the
    dashboard list: `BETTER_AUTH_SECRET` twice (Production, type Secret; Preview, type Config), `BETTER_AUTH_URL`
    Production only with value `https://daybook-nu-amber.vercel.app`, `GOOGLE_CLIENT_ID` (Production and
    Preview), `GOOGLE_CLIENT_SECRET` and `OAUTH_PROXY_SECRET` (type Secret, Production and Preview). All
    generated-secret files are deleted.
  - Step 7: scope slug `ridzzz0alams-projects`; previews are behind Vercel Authentication.
  - Step 8: Git Fork Protection is on (Settings → Security), recorded in part F.
- **Resolved 2026-12-19 (new session):**
  1. Test user: the human added it; the Audience page lists 3 test users (owner plus two accounts the human
     chose to keep). Runbook part F updated.
  2. Billing: confirmed linked; with the human's yes, Claude disabled billing for `daybook-518210` only.
     The `daybook-web` client still exists with exactly the two redirect URIs and no JavaScript origins.
  3. Vercel rechecked in the dashboard list: the human re-added Preview `BETTER_AUTH_SECRET` as type Secret.
     Production: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
     `OAUTH_PROXY_SECRET`; Preview: the same minus `BETTER_AUTH_URL`. `OAUTH_PROXY_SECRET` is one entry for
     both environments, so the values match. The two `BETTER_AUTH_SECRET` entries are type Secret and cannot be
     read, so that they differ rests on their separate generation.
- **Next step:** the human signs off part F's final check (T0's reviewer). Then tick T0 in tasks.md, add the
  STATUS handoff, reset this file to idle, merge into `main`, and start T1 on `feat/002-t1-production-migrations`.
- **Lesson:** verify the dashboard before deleting the only copy of generated values.
- **Open questions:** none.
