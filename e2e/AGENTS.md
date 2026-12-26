# e2e: browser tests (Playwright)

One file for each feature. `fixtures/` has the signed-in user (`auth.ts`) and helpers by feature. Use them before you write a new locator.

## Traps
- They use a real database. In CI each job has its own (ADR 0016). On this project's machines it is the `test` branch of Neon, which integration tests share: run one at a time there, with two workers at most.
- `HAS_COPY`: the app was built with `DEVICE_COPY_ENABLED=true`. CI runs all tests both ways. Set it for the build and the tests alike. With the copy, saving needs no
  request, so tests that let one fail or wait are skipped there (`NO_REQUEST`).
- Test a production build, as CI does. The dev server behaves differently for caching and prefetching.
- `openInboxAt` sets the browser's clock to 4 March 2027, 12:00 in Budapest, while the browser's zone is Los Angeles. So a date that follows the browser fails.
- Open `/app` before you write tasks to the database: that creates the Inbox.
- Call `waitForSaves(page)` before a reload and at the end. Deleting the user while a change is being saved can deadlock.
- Next.js keeps earlier pages hidden in the document: look in `main` if a text is found twice.
- Press Escape in the task detail only once its close button has the focus.
- A save can take over a second. Wait for what the user sees, never for a time.
- A test for a bug has to fail on the old code. Repeat it (`--repeat-each`) if the bug depends on timing.
- `SCREENS` runs a test at two sizes. It is for layout and the main path only, because each test takes seconds.
