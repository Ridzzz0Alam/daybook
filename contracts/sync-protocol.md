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
      "fields": { "title": "Buy milk", "dueAt": "2026-12-18T09:00:00Z" },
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

## Errors and limits

- `409 cursor_expired`: the cursor is too old (tombstones purged); the app must do a full resync.
- `413` when a push batch is too large; max size is published here once measured.
- `426 contracts_version_unsupported`: the app must update.
