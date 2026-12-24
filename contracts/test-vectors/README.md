# Shared test vectors

Input and expected output for the logic every Daybook app must compute identically. Each app's test suite loads
these JSON files and checks its own implementation against them. If a vector fails in one app, that app is wrong
(or the vector is, and the fix goes here first).

## Folders

| Folder | Covers |
|---|---|
| `recurrence/` | expanding RRULEs into occurrences in a time zone |
| `timezones/` | local wall-clock times to UTC and back, including DST gaps and overlaps; days as ranges of instants; which date it is now |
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

The `example.json` files show the shape for each folder. `timezones/` has real cases; the others get theirs during server
Phases 3 and 4.

## Time zones

| File | `input` | `expected` |
|---|---|---|
| `local-to-utc.json` | `local`, `tz` | `utc`; `local` is what the clock shows then, different only when the time was skipped |
| `utc-to-local.json` | `utc`, `tz` | `local` |
| `days.json` | `firstDay`, `lastDay` (included), `tz` | `startUtc` and `endUtc`; the end is not part of the range |
| `today.json` | `now`, `tz` | `date`, and `nextMidnight`, the instant at which the date changes |

- A local time that the clocks skip moves forward by the length of the gap. One that happens twice is the first of the two.
- A day starts at its first existing moment, which is not always 00:00.
- The cases for 2027 and later follow the clock-change rules known in 2026. If a country changes its rules, the case is corrected here
  and in the changelog.
