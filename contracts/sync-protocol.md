# Sync protocol

Status: draft. The clocks and the merge rules are final and have shared cases. The messages can still change while the server is built (005-T2). Every
Daybook app implements this exactly. Why it is this way: ADR 0003.

## Model

- Each app keeps a full copy of the user's data, as the server confirmed it.
- What the user does goes into a list of **waiting changes** on the device, and is sent ("pushed"). The screen shows the copy with the waiting changes on top.
- What changed on the server since the last time is fetched ("pulled") and takes the place of the copy.
- **The server merges.** An app never merges the copies of two devices, but it uses the same rules to show what a waiting change will do.

## Clocks

Each change has a hybrid logical clock (`hlc`): `<milliseconds, 13 digits>-<counter, 4 digits>-<device id>`, for example
`1734469200000-0003-01939f5e-8c00-7000-8000-00000000000a`. The device id is a lowercase UUID that the app makes once for each installation.

- Clocks sort by time, then counter, then device id in byte order. That is the same as sorting the text.
- An app remembers the latest clock that it has made or received. A new change gets the device's time if that is later, and otherwise the time of the latest clock with
  the counter one higher. After 9999 comes the next millisecond.
- Every answer has the time of the server (`serverTime`). If the device's time differs by more than a minute, the app corrects its own by the difference for new changes.
- A clock that is still more than five minutes ahead when it arrives gets the time of the server. The device's changes keep their order.

Shared cases: `test-vectors/hlc/`.

## Push

`POST /api/sync/push`

```json
{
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
      "input": { "taskId": "0193a000-0000-7000-8000-000000000002", "occurrenceDate": "2027-03-05" }
    }
  ]
}
```

Answer: `{ "results": [ { "id", "status", "code"?, "mergedInto"? } ], "serverTime": 1734469201000 }`, one result for each change, in their order.

| `status` | Meaning | The app |
|---|---|---|
| `done` | applied, wholly or in part, or lost against something later | forgets the change after the next pull |
| `merged` | a new tag had the name of another one. `mergedInto` is that one | uses that id in its waiting changes |
| `rejected` | not possible any more; `code` says why | takes it off the screen and tells the user what it was |

- Changes are applied in their order, each in a transaction of its own. A rejected one does not stop the next.
- The `id` makes a change count once. If it arrives again, the answer is the same as the first time, and nothing happens.
- An app sends its changes in the order in which they were made, and the next batch only after the answer to the last one.
- Codes: `invalid`, `not_found`, `gone` (deleted for good), `out_of_date` (what it was meant for is over), `taken` (another tag has the name).

### Changing fields

`fields` has only what the user changed. If there is nothing with this id yet, it is created, and needs all fields without a default.

| Entity | Groups of fields |
|---|---|
| `folder` | `name`; place: `position` |
| `list` | `name`; place: `folderId`, `position`; `view` |
| `column` | `name`; place: `listId`, `position` |
| `tag` | `name` |
| `task` | `title`; `notes`; `priority`; dates: `dueDate`, `dueAt`, `startDate`, `startAt`, `timeZone`; place: `listId`, `parentId`, `columnId`, `position`; each tag |

- **The fields of a group always go together**, all of them or none. A change with a part of a group, or with an unknown field, is `invalid`.
- The tags of a task are changes to it: `"tags": { "<tag id>": true }` puts one on, `false` takes it off. Each tag has its own clock.
- A change of notes also has `basedOn`: the clock of the notes that the user had when they wrote, or `null`.
- `position` is a fractional-index text. Ties go by id. Subtasks follow their task to another list. `parentId` never changes after creating.
- `folderId`, `listId` of a column, and `parentId` must exist. For the list and the column of a task see "Merge rules".

### Actions

For what touches several things that have to fit together. The server runs them with its own rules.

| Action | `input` |
|---|---|
| `completeTask`, `reopenTask` | `taskId` |
| `completeOccurrence`, `skipOccurrence` | `taskId`, `occurrenceDate` |
| `moveOccurrence` | `taskId`, `occurrenceDate`, the five date fields |
| `startRepeat` | `taskId`, `rule`, the five date fields |
| `changeLaterOccurrences` | `taskId`, `occurrenceDate`, `rule`, the five date fields, `newTaskId` for a later occurrence |
| `endBeforeOccurrence` | `taskId`, `occurrenceDate` |
| `removeRepeat` | `taskId` |
| `undo` | `changeId`: one of the device's own changes that can be undone |
| `trashTask`, `restoreTask` | `taskId` |
| `trashList`, `restoreList` | `listId` |
| `deleteFolder`, `deleteColumn`, `deleteTag` | the id |

Deleting for good and emptying the trash are not changes of this kind, because they cannot wait. They need a connection.

## Pull

`GET /api/sync/pull?since=<cursor>`

Answer: `{ "rows": [ { "entity", "id", "fields", "clocks" } | { "entity", "id", "gone": true } ], "cursor": "text", "hasMore": true, "serverTime": 1734469201000 }`

- A row comes as it is now, once, however often it changed. It takes the place of the row in the copy. `gone` takes it away.
- Fields that only the server sets come too, such as `completedAt`, `deletedAt` and the repeat rule of a task.
- Cursors are opaque text. An app stores one together with the rows that came with it, and never reads it.
- An app pulls until `hasMore` is false. The first time there is no `since`. Rows can refer to others that come later.
- An app's own changes come back too. A waiting change is forgotten once it was answered and a pull that started after that has ended.

## Merge rules

- **For each group of fields, the later change wins,** whatever the order in which they arrive. A group that nobody has changed yet counts as the oldest.
- **Completing and reopening** a task, and **the trash and restoring**, are two more groups like that: the later one wins.
- **The trash wins over other changes.** They are applied, and show when the task is restored, but do not bring it back.
- **Deleted for good is final:** later changes are rejected as `gone`.
- **An occurrence is completed once.** If it is over already, the change is `done` and nothing happens.
- **A list that is gone:** if the list of a task is in the trash or deleted, the task goes to the top of the Inbox. If only its column is gone, it goes to no column.
- **Notes:** if the clock of the notes is not `basedOn`, they were written on two devices without knowing of each other. The later text wins, and the other is kept as an
  earlier version (entity `noteVersion`: `taskId`, `text`, `hlc`) until the user dismisses it. Not if it is empty, the same, or from the same device.
- **A new tag with the name of another one,** in capital or small letters, becomes that one. Renaming to a name that is taken is rejected as `taken`.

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
- Subtasks have no dates: all five fields are `null`.
- The five fields are one group. A change of one of them sends all five, with `null` for those not used, so the dates of two devices are never mixed.
- Anything else is `invalid`. It is never changed into something close.
- Local times that the clocks skip or repeat: `test-vectors/timezones/`.

## Errors and limits

- `401`: the session ended. The app keeps its waiting changes until the same user signs in again.
- `409 cursor_expired`: the server no longer knows what changed since then. The app pulls from the start and keeps its waiting changes.
- `413`: the batch is too large. The limits are published here with the server (005-T2).
- `426 contracts_version_unsupported`: the app must update. It keeps its waiting changes.
