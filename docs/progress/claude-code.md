# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-19 (UTC)
- **Task:** 002-T0 [browser], Google OAuth client and auth secrets, from docs/specs/002-auth/tasks.md
- **Branch:** chore/002-t0-google-oauth
- **Why paused:** the human is starting a new context window
- **Done (runbook part F, docs/runbooks/001-cloud-setup.md):**
  - Step 1: Google Cloud project `daybook`, ID `daybook-518210`, no organization.
  - Step 2: consent screen: app `Daybook`, External, Testing; owner added as test user (Save clicked, not yet
    re-checked); scopes `openid`, `userinfo.email`, `userinfo.profile` saved.
  - Step 3: OAuth client `daybook-web` (client ID `46763772839-gteg4jvu0ve8prmb59b2l4jr4ho801to.apps.googleusercontent.com`,
    public), two redirect URIs (localhost and production callback), no JavaScript origins.
  - Step 5, local: `.env.local` has all four (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`
    matching the client above, `GOOGLE_CLIENT_SECRET`) filled, and no `OAUTH_PROXY_SECRET`. Checked by name only.
  - Step 7: scope slug `ridzzz0alams-projects`, recorded in part F. Previews are behind Vercel Authentication.
  - Vercel env (checked 2026-12-19 in the dashboard list, names and targets only):
    - OK: `GOOGLE_CLIENT_SECRET`, `OAUTH_PROXY_SECRET` (type Secret, Production and Preview);
      `GOOGLE_CLIENT_ID` (Production and Preview); `DATABASE_URL`, `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` as before.
    - NOT OK: `BETTER_AUTH_SECRET` has only a Preview entry, type Config (should be Secret); the Production
      entry is missing. `BETTER_AUTH_URL` targets Production and Preview again (should be Production only), and
      it was edited by the human at the same time, so its value may be wrong (possibly a secret pasted into the
      wrong row). Do not reveal its value; have the human overwrite it.
  - The first secrets file was deleted. A new Production `BETTER_AUTH_SECRET` (nothing uses the old one yet) is in
    `C:/Users/ridz/AppData/Local/Temp/claude/s/539264158428/scratchpad/vercel-prod-auth-secret.txt`. Never print it.
- **Waiting for the human, in Vercel → daybook → Settings → Environment Variables:**
  1. `BETTER_AUTH_URL` → Edit: Value `https://daybook-nu-amber.vercel.app`, Type Config, Environments
     Production only (untick Preview in the Environments dropdown), Save.
  2. Add Environment Variable: `BETTER_AUTH_SECRET`, value from the new file, Type Secret, Production only.
  3. Existing `BETTER_AUTH_SECRET` (Preview) → Edit: Type Secret (re-paste the value if asked; if it was lost,
     generate a new one the same way), keep Preview only.
  4. Delete the new file.
- **Next step:**
  1. Re-check the Vercel list (names, types, targets only): `BETTER_AUTH_SECRET` twice (Production, Preview,
     both Secret), `BETTER_AUTH_URL` Production only, the rest as above. Only then delete the file if it still exists.
  2. Re-check that the Audience page lists the owner as the only test user.
  3. Part F step 8: check Vercel Git fork protection and record the result in part F.
  4. Confirm project `daybook-518210` has no billing account linked (a console banner says the owner's
     billing account is charging, probably for the other project `snapspend`); tell the human either way.
  5. Run part F's final check with the human, add the STATUS handoff, reset this file to idle, merge the branch.
  6. Then T1 on its own branch (`feat/002-t1-production-migrations`). T1 has not started.
- **Lesson:** verify the dashboard before deleting the only copy of generated values.
- **Open questions:** none.
