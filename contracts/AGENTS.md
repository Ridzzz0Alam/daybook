# contracts: what all Daybook apps agree on

Other apps build against these files and never read the server's code. Read `README.md` first: files, versions and how apps use them.

## Traps
- A change to an endpoint, a sync message, sign-in or a merge rule changes this folder too, with an entry in `CHANGELOG.md` and a new version.
- The human reads every change here. One that breaks old clients needs the human's approval first.
- `test-vectors/` are cases in JSON that every app must pass. The server runs those for dates, repeating and typed dates in the
  `shared-cases.test.ts` files under `src/`. Those for sync (`hlc/`, `merge/`) wait for Phase 4.
- If a vector fails, first ask whether the code is wrong. Changing a vector changes the contract.
- The routes under `src/app/api/web/` are for our own web app only and are not part of the contract.
