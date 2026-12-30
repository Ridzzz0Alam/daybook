# Sync protocol

Status: in use by the web app since 005-T4c (2026-12-30). The server and the web app speak it as it is here. The clocks and the merge rules have shared cases. Every
Daybook app implements this exactly. Why it is this way: ADR 0003.

## Model

- Each app keeps a full copy of the user's data, as the server confirmed it.
- What the user does goes into a list of **waiting changes** on the device, and is sent ("pushed"). The screen shows the copy with the waiting changes on top.
- What changed on the server since the last time is fetched ("pulled") and takes the place of the copy.
- **The server merges.** An app never merges the copies of two devices, but it uses the same rules to show what a waiting change will do.

## Clocks

Each change has a hybrid logical clock (`hlc`): `<milliseconds, 13 digits>-<counter, 4 digits>-<device id>`, for example
`1734469200000-0003-01939f5e-8c00-7000-8000-00000000000a`. The device id has 1 to 36 characters
from `0-9`, `a-z` and `-`, and does not start with `-`. Our apps make a UUID once for each installation.

- Clocks sort by time, then counter, then device id in byte order. That is the same as sorting the text.
- An app remembers the latest clock that it has made or received. A new change gets the device's time if that is later, and otherwise the time of the latest clock with
  the counter one higher. After 9999 comes the next millisecond.
- Every answer has the time of the server (`serverTime`). If the device's time differs by more than a minute, the app corrects its own by the difference for new changes.
  If the latest clock it remembers is then more than five minutes ahead, it was made with the wrong time: the app forgets it. Before it sends more, it pulls
  until `hasMore` is false, and then gives its waiting changes new clocks in their order, after the latest clock that it has received. Without the pull, they could be earlier than its
  own changes that the server has counted already.
- The server remembers the latest clock that counted for each user. A clock that is still more than five minutes ahead when it arrives is replaced by the next one after
  that, at the server's time. So it stays after everything the device had seen, and the device's changes keep their order.

Shared cases: `test-vectors/hlc/`.

## Push

`POST /api/sync/push`, with `Content-Type: application/json`

```json
{
  "userId": "0193a000-0000-7000-8000-0000000000aa",
  "deviceId": "01939f5e-8c00-7000-8000-00000000000a",
  "changes": [
    {
      "id": "0193a001-0000-7000-8000-000000000001",
      "hlc": "1734469200000-0003-01939f5e-8c00-7000-8000-00000000000a",
      "entity": "task",
      "entityId": "0193a000-0000-7000-8000-000000000001",
      "fields": { "title": "Buy milk", "priority": 2 }
    },
    {
      "id": "0193a001-0000-7000-8000-000000000002",
      "hlc": "1734469200500-0000-01939f5e-8c00-7000-8000-00000000000a",
      "action": "completeOccurrence",
      "input": { "id": "0193a000-0000-7000-8000-000000000002", "occurrenceDate": "2027-03-05" }
    }
  ]
}
```

Answer: `{ "results": [ { "id", "status", "code"?, "mergedInto"? } ], "serverTime": 1734469201000 }`, one result for each change, in their order.

| `status` | Meaning | The app |
|---|---|---|
| `done` | applied, wholly or in part, or lost against something later | forgets the change after the next pull |
| `merged` | a new tag had the name of another one. `mergedInto` is that one | uses that id from now on. Changes that still have the old id are understood |
| `rejected` | not possible any more; `code` says why | takes it off the screen and tells the user what it was |

- `userId` is the user who made the changes. If somebody else is signed in now, the answer is `409 other_user` and nothing happens.
- `deviceId` is the one in the clocks. A change with the clock of another device is `invalid`.
- Changes are applied in their order, each in a transaction of its own. A rejected one does not stop the next.
- The `id` makes a change count once. If it arrives again, the answer is the same as the first time, and nothing happens.
- An app sends its changes in the order in which they were made, and the next batch only after the answer to the last one.
- Codes: `invalid`, `not_found`, `gone` (deleted for good), `out_of_date` (what it was meant for is over), `taken` (another tag has the name).

### Changing fields

`fields` has only what the user changed. If there is nothing with this id yet, it is created.

| Entity | Groups of fields | Needed to create it |
|---|---|---|
| `folder` | `name`; place: `position` | all |
| `list` | `name`; place: `folderId`, `position`; `view` (`"list"`); trash: `trashed` (`false`) | `name`, place |
| `column` | `name`; place: `listId`, `position` | all |
| `tag` | `name` | all |
| `task` | `title`; `notes` (`""`); `priority` (`0`); `completed` (`false`); dates: `dueDate`, `dueAt`, `startDate`, `startAt`, `timeZone`, `rule` (all `null`); place: `listId`, `parentId`, `columnId`, `position`; trash: `trashed` (`false`); each tag (off) | `title`, place |
| `noteVersion` | `dismissed` | only the server creates it |

In brackets: what it is if the change that creates it does not say. The clock of a group is under its name: `name`, `place`, `view`, `trash`, `title`, `notes`, `priority`,
`completed`, `dates`, `dismissed`, and `tag:<tag id>` for each tag.

- **The fields of a group always go together**, all of them or none. A change with a part of a group, or with an unknown field, is `invalid`.
- `"tags": { "<tag id>": true }` puts a tag on a task, `false` takes it off. A tag that was deleted is left out.
- `completedAt` is the time in the clock of the change, not the time when it arrived. If that is ahead of the server, it is the time of the server.
- The list of a column never changes after creating. The Inbox only takes changes of its `view`.
- A change of notes also has `basedOn`, next to `fields`: the clock of the notes that the user had when they wrote, or `null`.
- `position` is a fractional-index text that the app makes between the two neighbours. Two may be equal; ties go by id. To put
  something between two equal ones, the app first gives the second of them, and any others with the same text, new ones.
- `rule` is RFC 5545 text as in `test-vectors/recurrence/`, or `null`. Setting it starts a new repeat at the due date, which must be a date that the rule has: the app
  first moves it to the next one that fits (`first-date.json`). `null` ends the repeat. To change a task that repeats already, apps use the actions below. A change of the
  dates that arrives for one all the same comes from a device that did not know of the repeat, and if it is later, it replaces the repeat with what it says.
- A completed task does not repeat. If a rule arrives for one, the dates are set and the rule stays `null`.
- `parentId` never changes after creating. The list of a subtask is always that of its task, whatever was sent.

### Actions

For one occurrence of a repeating task, and for deleting what other things refer to. The server runs them with its own rules.
Their order of arrival counts, not their clock, except where "Merge rules" says so. "Today" and the time of completing are those in the clock.

| Action | `input` |
|---|---|
| `completeOccurrence`, `skipOccurrence` | `id` of the task, `occurrenceDate` |
| `moveOccurrence` | `id`, `occurrenceDate`, the date fields without `rule` |
| `changeLaterOccurrences` | `id`, `occurrenceDate`, the date fields with `rule` (`null`: it stays as it is), and `newTaskId` if it is not the current occurrence |
| `endBeforeOccurrence` | `id`, `occurrenceDate` |
| `removeDates` | `id` of a repeating task. The five date fields, `rule`, `repeat` and `occurrenceDate` become `null`. For a task that does not repeat, apps set the date fields to `null` instead |
| `undo` | `id` of the task, and `changeId`: the `id` of the last `completeOccurrence`, `skipOccurrence`, `endBeforeOccurrence` or `removeDates` |
| `deleteFolder`, `deleteColumn`, `deleteTag` | `id` |

An action on a task in the trash is `out_of_date`. Deleting something that is deleted already is `done`. `undo` is `out_of_date` if something else happened to the task's dates since. Everything else is undone by setting the fields to what they were. Deleting a task or list for good and emptying the trash cannot wait, so they are not changes of
this kind and need a connection.

## Pull

`GET /api/sync/pull?userId=<user>&since=<cursor>`. `userId` is the user whose copy the app has; if somebody else is signed in, the answer is `409 other_user`.

Answer: `{ "rows": [ { "entity", "id", "fields", "clocks" } | { "entity", "id", "gone": true } ], "cursor": "text", "hasMore": true, "serverTime": 1734469201000 }`

- A row comes as it is now, once, however often it changed. It takes the place of the row in the copy. `gone` takes it away.
- All fields that can be set come, `tags` with those that are on, and also these, which only the server sets:
  - `list`: `isInbox`, `deletedAt`, `trashedWith`
  - `task`: `completedAt`, `deletedAt`, `trashedWith`, `repeat`, `occurrenceDate` (of an occurrence, also a completed one), `repeatOf` (of a completed
    occurrence: the repeating task; of its subtasks: those they were copied from)
  - `noteVersion`: `taskId`, `text`, `hlc`, `createdAt`
- A task that repeats also has `repeat`, or `null`. It changes with the group `dates`, and has what an app needs to calculate every occurrence:

  | Field | Meaning |
  |---|---|
  | `startsOn` | the day from which the rule counts |
  | `repeatsFrom` | occurrences before this day are over, except moved ones |
  | `occurrenceDate` | the day that the rule gave the current occurrence |
  | `clockTime`, `timeZone` | the time on the clock and its zone, or `null` for all-day |
  | `startDaysBefore`, `startTime` | the start, counted from the due day, or `null` |
  | `touched` | occurrences that are not as the rule says: `originalDate`, `state` (`moved`, `skipped`, `completed`) and, if moved, the five date fields |

- Something in the trash has `trashedWith`: the id of what the user put there, which is its own or that of its list or task.
- Cursors are opaque text. An app stores one together with the rows that came with it, and never reads it.
- An app pulls until `hasMore` is false. The first time there is no `since`. Rows can refer to others that come later.
- An app's own changes come back too. A waiting change is forgotten once it was answered and a pull that started after that has ended.

## Merge rules

Values are checked before they are merged: types, lengths, dates as below, a rule that is supported. What does not pass is `invalid`, and the shared cases only have
values that do.

**Fields**

- **For each group of fields, the later change wins,** whatever the order in which they arrive. A group that nobody has changed yet counts as the oldest. This also goes for
  completing and reopening, and for the trash and restoring.
- **The trash is a group of its own,** so other changes to something in it are applied and show after restoring, but do not bring it back.
  One exception: a task that is there only because its list went there, and is moved to a list that is not in the trash, comes back in that one.
- **A list in the trash takes its tasks with it,** and a task its subtasks, unless they are in the trash already. Restoring brings back those with the same
  `trashedWith`, and nothing that was put there before. A new subtask of a task in the trash goes there with it. A task that went there with something
  else, and that the user puts there too, stays when the other comes back.
- What the server changes because of a change gets the clock of that change, unless it has a later one. Examples: the subtasks of a completed task; the dates of a repeating
  task after an occurrence was completed. Not for a list whose folder was deleted, and a task whose column was: otherwise an earlier move to somewhere else would
  be lost if it arrives later.
- **Notes:** if the clock of the notes is not `basedOn`, they were written on two devices without knowing of each other. The later text wins, and the other is kept as a
  `noteVersion` (`taskId`, `text`, and `hlc`, the clock of that text) until the user dismisses it. Not if it is empty, the same, or from the same device.

**Repeating tasks**

- **An occurrence is completed or skipped once.** If it is over already, the change is `done` and nothing happens.
- For the next occurrence, all subtasks are open again, with the clock of that change. A tick for the one before that arrives later does not count.
- Two devices that move the same occurrence: the later one wins. Its clock is under `occurrence:<date>`.
- `completed: true` for a task that repeats or together with a rule, and an action on an occurrence that the task no longer has, are rejected as `out_of_date`. So if two devices change "all later
  ones" from the same date, the first to arrive counts, and the user of the other one is told.

**What is gone**

- **Deleted for good is final:** later changes are rejected as `gone`.
- If the list of a task is in the trash or deleted when the change arrives, the task goes to the top of the Inbox. This also goes for a task in the trash that is moved to another
  list there. If its column is gone, it goes to no column. If the folder
  of a list is gone, it goes to no folder.
- **A new tag with the name of another one,** in capital or small letters, becomes that one, and the server remembers its id. Renaming to a name that is taken is rejected as
  `taken`.

Shared cases: `test-vectors/merge/`.

## Entities in v1

`folder`, `list`, `column`, `task`, `tag`, `noteVersion`. Reminders, habits, focus sessions and settings follow with their phases.

## Dates of a task

A due date is all-day or timed. An all-day date is a calendar date and the same in every time zone. A timed date is an instant, with
the time zone it was entered in.

| Field | All-day | Timed | No date |
|---|---|---|---|
| `dueDate` | `"2027-03-05"` | `null` | `null` |
| `dueAt` | `null` | `"2027-03-05T16:00:00Z"` | `null` |
| `startDate` | a date, or `null` | `null` | `null` |
| `startAt` | `null` | an instant, or `null` | `null` |
| `timeZone` | `null` | `"Europe/Budapest"` | `null` |

- Dates are `YYYY-MM-DD`. Never turn one into an instant to store or send it. Instants are RFC 3339 in UTC, ending in `Z`, on a
  whole minute. `timeZone` is an IANA name, not an offset.
- The start is not after the due date. It may be the same.
- Years are 1970 to 2099; for an instant, on the clocks of its `timeZone`.
- Subtasks have no dates: all five fields and `rule` are `null`.
- The five fields and `rule` are one group. A change of one of them sends all six, with `null` for those not used, so the dates of two devices are never mixed.
- Anything else is `invalid`. It is never changed into something close.
- Local times that the clocks skip or repeat: `test-vectors/timezones/`.

## Errors and limits

- `401`: the session ended. The app keeps its waiting changes until the same user signs in again.
- `409 other_user`: the changes or the copy belong to another user. The app keeps them until that user signs in, and shows this one nothing of them.
- `409 cursor_expired`: the server cannot tell what changed since then. The app pulls from the start and keeps its waiting changes.
- `400 invalid`: the request as a whole is wrong. A single wrong change is `rejected` instead.
- `413 too_large`: more than 100 changes, or more than 1,000,000 bytes. The app sends fewer at a time.
- `426 contracts_version_unsupported`: the header `Daybook-Contracts-Version` is missing, or its version does not fit that of the server, which is in every answer. While
  the version starts with 0, the first two numbers must be the same. The app must update. It keeps its waiting changes.
