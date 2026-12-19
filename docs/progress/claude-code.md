# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-19 (UTC)
- **Task:** 002-T0 [browser], Google OAuth client and auth secrets, from docs/specs/002-auth/tasks.md
- **Branch:** chore/002-t0-google-oauth
- **Why paused:** the human is starting a new context window
- **Done (runbook part F, docs/runbooks/001-cloud-setup.md):**
  - Step 1: Google Cloud project `daybook`, ID `daybook-518210`, no organization.
  - Step 2: consent screen (Google Auth Platform) created by the human: app `Daybook`, External, Testing.
    The owner was added as the only test user (Save clicked, not yet re-checked on the Audience page).
    Scopes `openid`, `userinfo.email` and `userinfo.profile` saved.
  - Step 3: OAuth client `daybook-web` (Web application), with exactly two redirect URIs,
    `http://localhost:3000/api/auth/callback/google` and
    `https://daybook-nu-amber.vercel.app/api/auth/callback/google`, and no JavaScript origins. Create was
    clicked; Claude did not look at the dialog that shows the secret.
  - Step 5, local part: `.env.local` now has a generated `BETTER_AUTH_SECRET`,
    `BETTER_AUTH_URL=http://localhost:3000`, and empty `GOOGLE_CLIENT_ID=` and `GOOGLE_CLIENT_SECRET=` lines for
    the human to fill.
  - Step 5, Vercel part: generated values are in a file outside the repo,
    `C:/Users/ridz/AppData/Local/Temp/claude/s/539264158428/scratchpad/vercel-auth-secrets.txt`
    (Production: `BETTER_AUTH_SECRET`, `OAUTH_PROXY_SECRET`, `BETTER_AUTH_URL`; Preview: its own
    `BETTER_AUTH_SECRET` and the same `OAUTH_PROXY_SECRET`). Never print it. If the file is gone (scratchpad
    cleared), regenerate the values with `openssl rand -base64 32` the same way and tell the human.
- **Waiting for the human:** copy the Google client ID and secret into `.env.local` and into Vercel as
  `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (Production and Preview); paste the values from the secrets
  file into Vercel; then delete the file.
- **Next step:**
  1. Check with `grep -c` on names only (never values) that the four auth variables in `.env.local` are filled.
  2. Re-check that the Audience page lists the owner as the only test user.
  3. Part F step 7: read the Vercel scope slug from a preview hostname and write it into part F.
  4. Part F step 8: check Vercel Git fork protection and record the result in part F.
  5. Confirm project `daybook-518210` has no billing account linked. A console banner says the owner's billing
     account "My Billing Account" is incurring charges, probably for the other project `snapspend`; tell the
     human either way.
  6. Run part F's final check with the human, add the STATUS handoff, reset this file to idle, merge the branch.
  7. Then T1 on its own branch (`feat/002-t1-production-migrations`). T1 has not started.
- **Open questions:** none.
