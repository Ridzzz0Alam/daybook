# Sync protocol, outline

Status: draft, finalised during server Phase 4. Every Daybook app implements this exactly.

## Model

- Each app keeps a full local copy of the user's data (IndexedDB, SQLite, Room, SwiftData/SQLite).
- Local changes go into a local **outbox** and are pushed; remote changes are pulled by **cursor**.
- The server is the meeting point, not the only truth: merges follow the rules below, the same on every side.

## Clock: hybrid logical clock (HLC)

Each change carries `hlc`: a string `"<physicalMillis 13 digits>-<counter 4 digits>-<deviceId>"`, for example
`"1734469200000-0003-01JFX..."`. Comparison is by physical time, then counter, then device id, so every app
orders the same changes the same way even when device clocks disagree. Exact encoding is fixed by the HLC test
vectors.

## Push

`POST /api/sync/push`

```json
{
  "deviceId": "uuid",
  "mutations": [
    {
      "idempotencyKey": "uuid",
      "entity": "task",
      "entityId": "uuid",
      "op": "upsert",
      "fields": {
        "title": "Buy milk",
        "dueDate": null,
        "dueAt": "2026-12-18T09:00:00Z",
        "startDate": null,
        "startAt": null,
        "timeZone": "Europe/Budapest"
      },
      "hlc": "1734469200000-0003-<deviceId>"
    }
  ]
}
```

Response: `{ "applied": ["idempotencyKey"], "rejected": [{ "idempotencyKey": "...", "code": "..." }], "serverCursor": "string" }`.

- Ops: `upsert` (fields given are set; others untouched) and `delete` (sets the tombstone).
- A repeated `idempotencyKey` is reported as applied and changes nothing.
- Batches are applied in order, in one transaction per batch.

## Pull

`GET /api/sync/pull?since=<cursor>&limit=500`

Response: `{ "changes": [ { "entity", "entityId", "op", "fields", "hlc", "deviceId" } ], "nextCursor": "string", "hasMore": true }`.

- Cursors are opaque strings. Apps store them and never parse them.
- An app pulls until `hasMore` is false. A first sync starts with no `since`.
- Changes the app made itself come back too; applying them again must be harmless.

## Merge rules

- **Field-level last-write-wins:** for each field, the value with the highest HLC wins. Different fields of the
  same task edited on two devices both survive.
- **Delete wins over older edits:** a tombstone with a higher HLC hides the entity; an edit with a higher HLC
  than the tombstone does *not* resurrect it (decide and record in ADR 0003 before v1).
- **Ordering:** list and Kanban order uses fractional-index strings in `position`; ties break by entity id.
- Every rule here has test vectors in `test-vectors/merge/`.

## Entities in v1

`list`, `task`, `tag`, `taskTag`, `reminder`, `habit`, `habitCheckin`, `focusSession`, `userSettings`.
Field names and types follow `api/openapi.yaml`.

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
- **The five fields always go together.** A mutation that changes one of them sends all five, with `null` for those not used. They then
  carry the same `hlc`, so field-level last-write-wins keeps or replaces all of them, and never mixes the dates of two devices.
- Anything else is refused as invalid. It is never changed into something close.
- Local times that the clocks skip or repeat: `test-vectors/timezones/`.

## Errors and limits

- `409 cursor_expired`: the cursor is too old (tombstones purged); the app must do a full resync.
- `413` when a push batch is too large; max size is published here once measured.
- `426 contracts_version_unsupported`: the app must update.
