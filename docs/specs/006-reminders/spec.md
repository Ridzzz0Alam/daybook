# 006: Reminders, spec

- **Status:** approved by human, 2026-12-30, with every recommendation at the end. **Postponed by the human on 2026-12-30: the website comes first, and phones with the app later.**
- **Phase:** 5, Reminders pipeline

## Problem

A due date makes no sound. Daybook knows that a call is at 17:00, but the user finds out only by looking at the page at the right moment. Anything
that must happen on time still needs another app.

## User stories

- As a user, I want my phone and laptop to tell me when something is due, also when Daybook is closed.
- As a user, I want to be told some time before, so that I can prepare or leave in time.
- As a user, I want the important ones to come back until I have done them.
- As a user, I want to put a reminder off for a few minutes or until tomorrow, so that I need not change the task.
- As a user, I want one message in the morning with what the day has, so that I need not open the app to know.
- As a user, I want to be sure: a reminder that Daybook has accepted comes, once, and on time.

## Words

- **Reminder:** belongs to one task and says when to tell the user: at the due time, or some time before it.
- **Notification:** what a device shows. One reminder gives one on each device that is switched on.
- **Digest:** one message a day about all tasks of that day.
- **Insistent:** a reminder that comes again until the task is completed or the user stops it.

## Acceptance criteria

(Q1) to (Q7) mark criteria that follow from the questions at the end. The human accepted all recommendations.

### Reminders on a task

- [ ] A task with a due date can have up to 5 reminders. They can be added, changed and removed in the task detail and in the date picker.
- [ ] For a timed task: at the due time, or 1 minute to 30 days before. For an all-day task: on the day or up to 30 days before, at a time of day that the user chooses.
- [ ] A new timed task gets a reminder at its due time by itself. The settings can change that to another time before, or to none. Tasks that exist already get none. (Q1)
- [ ] When the due date changes, its reminders move with it. When it is removed, they go too, and "Undo" brings them back.
- [ ] A task that is completed, in the trash or deleted reminds of nothing. Reopening or restoring it brings back the reminders that are still to come, never those that have passed.
- [ ] Setting a reminder for a moment that has passed says so, and sends nothing.
- [ ] A repeating task reminds of each occurrence. One that is skipped or completed ahead does not remind, and one that was moved reminds at its new time.
- [ ] A row, a card and the calendar show with a sign and in words for a screen reader that a task has a reminder.

### Time zones and daylight saving

- [ ] A reminder of a timed task keeps its distance to the due moment, also when the user changes the time zone.
- [ ] The reminder of an all-day task and the digest come at their time on the clock in the user's zone. After a change of the zone they follow the new one.
- [ ] A time that the clocks skip moves forward by the length of the gap, and one that happens twice means the first, as for dates (spec 004). Nothing comes twice or is left out on those days.

### Notifications

- [ ] Daybook asks for permission only after the user has pressed a button for it, never by itself. If it was refused, the settings say how to allow it in the browser.
- [ ] The settings list the devices that get notifications, with a name and the date they were added. Each can be removed, and this one tested with a button.
- [ ] A notification shows the title of the task and when it is due. A setting hides the title, for a locked screen. (Q2)
- [ ] Pressing it opens the task, also if Daybook was closed or is offline.
- [ ] Where the browser can show buttons (Chrome, Edge, Android), it has "Complete" and "Snooze". Elsewhere, such as on an iPhone, the open task offers both.
- [ ] Snooze offers 10 minutes, 1 hour and tomorrow morning. It does not change the due date, and works for this one time.
- [ ] On an iPhone or iPad, where only an installed app may do this, the settings say so and link to how to install.
- [ ] Signing out ends the notifications on that device. Another user who signs in there never gets those of the one before.

### Insistent reminders

- [ ] A reminder can be insistent: it comes again every 5 minutes, 12 times at most, until the task is completed, snoozed or stopped. (Q3)
- [ ] It takes the place of the one before, so the device never shows a pile of them. It is never sent by email.

### Email and the digest

- [ ] The user can have reminders by email too, for all tasks or none. It is off at first. (Q4)
- [ ] The digest comes once a day at a time that the user chooses, by notification, email or both. It is off at first. It has the overdue tasks and those of the day, in the order of the calendar. (Q4)
- [ ] On a day without tasks there is no digest.
- [ ] An email has text and HTML, reads well without pictures, and has a link that ends such emails without signing in.
- [ ] If the free limit of emails for a day is reached, the notifications still come, and the settings say that emails were left out.

### On time and once

- [ ] 99 of 100 reminders are given to the push service or the email service within 60 seconds of their time. This is measured for real ones all the time, and in a test with 5,000 that are due at the same moment.
- [ ] A reminder is never lost: not if the server stops in the middle, not if a service answers with an error, and not if the change of the task and the server's crash fall together.
- [ ] The user sees each reminder once. If one has to be sent again because nobody knows whether it arrived, it takes the place of the first.
- [ ] A service that fails is tried again after longer and longer pauses. After the last try, the reminder is kept as failed, and the human gets an alert. The settings say it in plain words.
- [ ] After a breakdown, late reminders of up to 24 hours come with the time at which they were due. Older ones do not come.
- [ ] A change of the task up to 10 seconds before the time still counts, if the server has it by then.

### Offline and several devices

- [ ] Reminders can be read and changed offline like the rest of a task, and follow the merge rules of `contracts/sync-protocol.md`: two devices that both change one end up the same.
- [ ] A task that was completed offline can still remind, because the server does not know yet. Pressing the notification then shows it as completed.
- [ ] A device without a connection gets its notifications when it is back, if they are less than 24 hours old.

### Cleaning up

- [ ] What has been in the trash for 30 days is deleted for good. The trash says so, and shows for each item when. (Q5)
- [ ] What sync no longer needs is deleted after 90 days: answers to old changes, and the marks of things that are gone. A device that was away longer loads everything again, and keeps its waiting changes (spec 005). (Q5)

### Safety and cost

- [ ] Only our own scheduler can start the sending: a request without a valid signature, or an old one sent again, is refused.
- [ ] A user can only see, change and trigger their own reminders and devices. The isolation test covers every new function.
- [ ] Titles, email addresses and the addresses of devices are never in a log.
- [ ] The server only sends to the addresses of known push services, never to any address that a browser hands in.
- [ ] While nothing is due, the scheduler does not wake the database, except for a check at most every 6 hours. The whole phase stays within the free plans.

### What the user sees

- [ ] Everything works by keyboard and with a screen reader, and fits 360px in light and dark mode. `ui.md` has the design.

## What the plan has to solve

Not decided here, but found while writing. Each was checked on 2026-12-30 in the documentation of the service.

- **Asking the database every minute does not fit the free plan.** ARCHITECTURE 6 plans that. Neon sleeps after 5 minutes without a query, and a query every minute keeps it awake for about 730 hours a
  month. At 0.25 CU that is about 180 CU-hours, and the plan has 100 for the project. The scheduler has to know the next moment by itself. Cloudflare's Durable Objects are
  in its free plan and can set an alarm for one moment, run at least once and try again after an error. The server would tell it the next moment after each change. This needs an ADR that changes ADR 0002, and a safety net for a message that got lost.
- **Vercel's own scheduler** runs at most once a day on our plan, so it can only be a safety net.
- **Email without a domain.** Resend sends to the address of its own account only, until a domain is verified. That is enough for one owner, if the account has the same address as Daybook. The limit is 100 emails a day.
- **A push service answers when it has the message, not when the device has shown it.** So the 60 seconds end there. A browser may also be closed by the system; then the message waits.
- **Browsers demand that each push shows something.** So Daybook cannot silently take back a notification that another device has dealt with.
- **The same pipeline** sends the webhooks of phase 7. It should not know what a reminder is.

## Out of scope

- Reminders without a due date, by place, or for another person. Phrases such as "remind me 10 min before".
- Notifications that need no server at all. Browsers have no dependable way for that; the native apps can do it later.
- Taking a notification away from the phone when the task was completed on the laptop.
- Quiet hours (Q6). Sounds of our own. Text messages, Slack and other channels (phase 8). Webhooks (phase 7).
- Reminders for habits and the focus timer (phase 6), which will use the same pipeline.

## Questions for the human

None open. On 2026-12-30 the human accepted every recommendation below.

1. **Should a new timed task remind by itself?** Without it, a time alone still makes no sound, which was the problem. With it, a task typed as "call mum 5pm" just works.
   *Recommended: yes, at the due time, and it can be switched off. All-day tasks get none by themselves.*
2. **Is the title shown on a locked screen?** A notification without it is of little use, but anyone near the phone can read it. *Recommended: shown, with a setting to hide it.*
3. **How often may an insistent reminder come?** *Recommended: every 5 minutes, 12 times at most, so one hour.* Without an end it could ring all night and use up limits.
4. **Email: what for?** *Recommended: the digest and reminders by email, both off at first.* The cheaper way is only the digest: less to build, and notifications already cover reminders.
   Both need a Resend account, which you create. A domain of our own (about €10 a year) is not needed now.
5. **May Daybook delete things by itself?** It cannot be undone. *Recommended: yes, the trash after 30 days, with the date shown on each item, starting to count from the day this goes live, so nothing goes at once.*
   And old sync data after 90 days. Otherwise both grow for ever. If you are unsure, I leave the trash alone and clean only the sync data.
6. **Quiet hours in Daybook?** *Recommended: no.* Phones and computers have that for all apps, and two places that hold back a reminder make it hard to know why one did not come.
7. **A Cloudflare account** is needed for the scheduler. It is free and needs no card as far as I know; I will check that before you sign up. You create it, and I set up the rest by the runbook. *Recommended: yes.*
   The other way is to pay for Neon or for a server that is always on, such as Railway.

**One thing to do before the first task with notifications:** the open check "Installing Daybook" from `docs/specs/005-offline-sync/try-out.md`. On an iPhone, notifications only work in the installed app, so a problem there would stop this phase too.
