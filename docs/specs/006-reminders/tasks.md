# 006: Reminders, tasks

- **Status:** draft, 2026-12-30, not approved. **Postponed by the human on 2026-12-30: the website comes first, and phones with the app later.**

Order: T1 → T2 → T3 → T4 → T5 → T6. T0 is due before T4.
Owner is Claude Code unless it says otherwise. "High-risk" means a second review and the human's yes before the merge (`docs/WORKFLOW.md`).

- [ ] **T0: UI design**
  - Owner: Gemini Neon (`ui.md` only)
  - Reviewers: Claude Code, then the human approves the design
  - Do: reminders in the date picker and the task detail, the sign on rows, cards and calendar, snooze and stop in an open task, asking for permission and what to do when it was refused,
    devices, settings, notification texts, emails, dates in the trash.
  - Acceptance: spec "What the user sees", at 360px and on the desktop, light and dark, with keyboard and screen reader texts.
  - Test: none (doc).
  - Depends on: spec approved.

- [ ] **T1: Reminders in the data, and the planner**
  - Reviewers: high-risk (migration, contract, sync)
  - Do: migration 0008 with the triggers, contract 0.9.0, reminders and snooze in sync, on the server and on the device, the planner, shared cases. Nothing is sent and nothing is on the screen yet.
  - Acceptance: spec "Reminders on a task" and "Time zones" without the screen; two devices end up the same.
  - Test: shared cases, random cases, the simulator with reminders, every write path leaves no mark, time of a change with 10,000 tasks.
  - Depends on: plan approved.

- [ ] **T2: Sending**
  - Reviewers: high-risk (internal endpoint, every query)
  - Do: taking jobs, deliveries, retries, failures, the signed endpoint, the sender for push with the check of addresses, measuring. With a local push service only.
  - Acceptance: spec "On time and once" and "Safety and cost", as far as they do not need the scheduler.
  - Test: 5,000 at once; killed in the middle; two runs at once; isolation.
  - Depends on: T1.

- [ ] **T3: The scheduler and the first real notification [browser]**
  - Reviewers: high-risk (secrets, cloud, sign-out)
  - Do: runbook 002, `workers/scheduler/`, variables in Vercel, `push` in the service worker, devices in the settings with the test button, signing out.
  - The human: creates the Cloudflare account and signs in; tries the test button on phone and laptop.
  - Acceptance: spec "Notifications" for permission, devices and signing out. A real alarm arrives with the page closed. The database sleeps when nothing is due.
  - Test: rules of the scheduler with a fake clock; e2e for subscribing and signing out.
  - Depends on: T2, and Daybook installed on the human's phone.

- [ ] **T4: Reminders on the screen**
  - Reviewers: high-risk (changes tasks from outside a page)
  - Do: choosing reminders, the default for a new time, signs, "Complete" and "Snooze" on the notification and in the task, insistent reminders, hiding titles.
  - Acceptance: spec "Reminders on a task", the rest of "Notifications", "Insistent reminders", "Offline and several devices".
  - Test: e2e for each, also offline; axe and 360px.
  - Depends on: T0, T3. From here on the human can use reminders.

- [ ] **T5: Email and the digest [browser]**
  - Reviewers: high-risk (a public link that changes settings)
  - Do: Resend, templates, reminders by email, the digest on both channels, unsubscribing, the limit of the day.
  - The human: creates the Resend account with the same address as Daybook, and puts the key into Vercel.
  - Acceptance: spec "Email and the digest".
  - Test: digest on days with a clock change and without tasks; unsubscribing; the limit; no email sent twice.
  - Depends on: T4.

- [ ] **T6: Cleaning up, measuring, closing**
  - Reviewers: high-risk (deletes data; migration 0009); the review of the whole phase
  - Do: the trash after 30 days with the date on each item, old sync data after 90 days, first a week in which it only counts. The SLO from real use, a DEVLOG entry, a list for the human to try.
  - Acceptance: spec "Cleaning up". Every criterion checked.
  - Test: nothing younger goes; nothing of another user goes; a device with an old cursor loads everything and keeps its waiting changes.
  - Depends on: T5, and the human's yes before the deleting is switched on.
