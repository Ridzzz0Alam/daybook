# 005: Offline and sync, spec

- **Status:** draft, waits for the human
- **Phase:** 4, Offline and sync

## Problem

Daybook needs a connection for everything. In a train or on bad Wi-Fi it does not open, and a change that cannot be sent is lost when the page
closes. With a phone and a laptop, a page that stays open shows old tasks until it is loaded again.

## User stories

- As a user, I want to open Daybook without a connection and see all my tasks, so that I can rely on it anywhere.
- As a user, I want to add, change and complete tasks offline, and have them saved later without doing anything.
- As a user, I want my phone and my laptop to show the same, even if I changed things on both while they were offline.
- As a user, I want to know whether my changes are saved, and to lose no text when two devices disagree.
- As a user, I want to install Daybook on my phone and computer like an app.

## Words

- **Sent**: the server has the change. **Waiting**: it is only on this device.
- **Later** and **earlier** mean when the user made a change, not when it reached the server. ADR 0003 says how devices with wrong clocks agree on it.

## Acceptance criteria

### Offline

- [ ] After one visit with a connection, Daybook opens without one, at any of its addresses: lists, boards, calendar views, tags, search, trash, an open task.
- [ ] Offline, all tasks are there, also completed ones and those never opened on this device.
- [ ] These work offline and show at once: everything with tasks, subtasks, dates, repeats, tags, order and boards; adding, renaming and moving
      lists, folders and columns; moving to the trash and restoring.
- [ ] These need a connection, and say so when there is none: signing in and out, settings, deleting for good, emptying the trash.
- [ ] Search works offline on titles and notes. It finds the same tasks for whole words; their order may differ.
- [ ] Waiting changes survive closing the tab, the browser and the computer. They are sent when Daybook is open and there is a connection.
- [ ] A new version of Daybook never loses waiting changes, and an old page that is still open can still send its own.

### Two devices

- [ ] Changes to different things of one task both stay: a new title from the phone and a new date from the laptop.
- [ ] If both changed the same thing, the later change wins, on every device, whichever arrives first. What belongs together is never mixed:
      the date fields, the place (list, column, order), and a repeat rule.
- [ ] **Notes** changed on both without knowing of each other: the later text wins, and the other one is kept and shown in the task on every device
      until the user has copied or dismissed it.
- [ ] Completing the same occurrence of a repeating task on both completes it once. The next date is right.
- [ ] A task changed on one device and moved to the trash on the other stays in the trash, whichever was later. Restoring it shows the change.
- [ ] What was deleted for good never comes back.
- [ ] A task added to or moved into a list that is gone goes to the Inbox. If only the column is gone, it goes to "No column".
- [ ] The same tag added on both is one tag, with the tasks of both.
- [ ] If a change can no longer be done, the user reads which one and why, and text they typed can still be copied.

### Getting it there safely

- [ ] A change sent twice counts once. A lost answer, a repeated or late request, or a closed tab leads to the same end as a perfect connection.
- [ ] After any order of changes, losses and repeats, all devices and the server hold the same once everything is sent and received.
- [ ] An open and visible page gets changes from other devices within a minute, and at once when the user comes back to it.
- [ ] Two tabs of one browser show the same at once and never send a change twice.
- [ ] A device that was away for so long that the server no longer knows what it missed loads everything again. Its waiting changes are kept and sent.
- [ ] A clock that is wrong by a day on one device cannot make that device win every time.

### Accounts and privacy

- [ ] A device only gets the data of the signed-in user. The isolation test covers sending and receiving.
- [ ] Signing out deletes the copy on the device. If changes are waiting, Daybook says how many and asks first.
- [ ] If the session ended while offline, the tasks and waiting changes stay, and signing in again sends them. Another user who signs in never sees them.

### What the user sees

- [ ] Nothing when all is well. Otherwise a small status in the frame: offline, how many changes wait, or that something could not be saved.
- [ ] It works by keyboard, is read out by a screen reader without interrupting, and fits 360px in light and dark mode.
- [ ] Daybook can be installed on Android, iOS, Windows and macOS, with its own name and icon.

### Speed, with 10,000 tasks

- [ ] A change shows within 100 ms. Opening Daybook from the copy on the device shows the tasks within 1 second on the laptop.
- [ ] The first download is done within 5 seconds at 10 Mbit/s, and the page can be used meanwhile.
- [ ] Receiving when nothing changed takes the server under 10 ms in the database.

### Shared test cases

- [ ] `contracts/sync-protocol.md` describes what is built, and `test-vectors/hlc/` and `test-vectors/merge/` have real cases that the server and the browser pass.

## Decisions for you

Each is already in the criteria above as recommended. Say so if you want one to be different.

1. **Keep both texts when notes collide.** Otherwise the earlier text is gone. It costs a small table and a box in the task detail.
2. **The trash wins over a change.** The other way, tasks would come back by themselves. Nothing is lost, because restoring shows the change.
3. **All tasks are copied to the device,** readable by anyone who can use your account on that computer. Signing out deletes them.
4. **Deleting for good needs a connection,** because it cannot be undone.

## Out of scope

- Several people editing one list, and seeing changes while someone types.
- Sending changes while Daybook is closed. Not all browsers can do it; it can be added later.
- Notifications (phase 5), native apps, and merging two texts word by word.
- Emptying the trash after 30 days and clearing old sync data by a timer: the timer comes with phase 5.
