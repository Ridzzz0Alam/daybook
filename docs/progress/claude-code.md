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
- **Open items, for the human:**
  1. **Test user not saved.** The Audience page test-user table is still empty after two attempts by Claude
     (typed the owner's address, Enter, Save; the table showed "No rows to display" after reload). The human
     should add their own account under Google Auth Platform → Audience → Test users → Add users, and look for
     an error message. Claude stopped retrying.
  2. **Billing may be linked.** Opening Billing for project `daybook-518210` redirected to the paid billing
     account overview (`My Billing Account`) instead of saying the project has no billing account. So
     `daybook-518210` is probably linked. The OAuth client needs no billing. Ask the human whether to unlink it
     (Billing → Account management, or project → Billing → Disable billing); do not change it without a yes.
  3. Optional: make the Preview `BETTER_AUTH_SECRET` type Secret (it is Config, so readable in the dashboard).
- **Next step:** check items 1 and 2 with the human; then run part F's final check, add the STATUS handoff,
  reset this file to idle and merge the branch. Then T1 on its own branch (`feat/002-t1-production-migrations`);
  T1 has not started.
- **Lesson:** verify the dashboard before deleting the only copy of generated values.
- **Open questions:** whether to unlink billing from `daybook-518210` (item 2).
