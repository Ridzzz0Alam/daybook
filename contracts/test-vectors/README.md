# Shared test vectors

Input and expected output for the logic every Daybook app must compute identically. Each app's test suite loads
these JSON files and checks its own implementation against them. If a vector fails in one app, that app is wrong
(or the vector is, and the fix goes here first).

## Folders

| Folder | Covers |
|---|---|
| `recurrence/` | expanding RRULEs into occurrences in a time zone |
| `timezones/` | converting local wall-clock times to UTC, including DST gaps and overlaps |
| `hlc/` | HLC generation, parsing and ordering |
| `merge/` | applying remote changes to local state under the merge rules |

## File format

One file per topic, for example `recurrence/basic.json`:

```json
{
  "description": "what this file tests",
  "contractsVersion": "0.1.0",
  "cases": [
    {
      "name": "unique, readable name",
      "input": { },
      "expected": { }
    }
  ]
}
```

Rules:

- Case names never change once published; add new cases instead of editing old ones.
- Every bug found in any app adds a case here.
- Times in UTC (`Z`); zones as IANA names.

The `example.json` files show the shape for each folder. Real cases are written during server Phases 3 and 4.
