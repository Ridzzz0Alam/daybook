# Shared test vectors

Input and expected output for the logic every Daybook app must compute identically. Each app's test suite loads
these JSON files and checks its own implementation against them. If a vector fails in one app, that app is wrong
(or the vector is, and the fix goes here first).

## Folders

| Folder | Covers |
|---|---|
| `recurrence/` | repeat rules: which are allowed, their dates, and their moments in a time zone |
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

## Recurrence

Rules are RFC 5545 text without `RRULE:` in front. The supported parts are in the table in `docs/specs/004-time/spec.md`.

| File | `input` | `expected` |
|---|---|---|
| `all-day.json` | `rrule`, `startDate`, `from`, `to` (included) | `dates` |
| `timed.json` | `rrule`, `dtstartLocal`, `tz`, `from`, `to` (included) | `occurrencesUtc`; `from` and `to` are dates that the rule gives, in local time |
| `next.json` | `rrule`, `startDate`, `completed`, `today` | `next`: the first date after `completed` that is not before `today`, or null |
| `first-date.json` | `rrule`, `date` | `startDate`: where a rule starts when `date` was chosen, or null if no date fits |
| `refused.json` | `rrule` | `valid`, always false |
| `canonical.json` | `rrule` | `canonical`, the text to store |

`example.json` has `count` instead of a range: the first so many occurrences.

- The rule gives calendar dates. The clock time and zone are put on each date afterwards, by the rules under "Time zones". So an occurrence in a
  gap moves forward on that day only, and still counts for `COUNT`.
- The start is always the first occurrence. `first-date.json` says how to get there; `INTERVAL` plays no part in it.
- `COUNT` counts from the start, wherever the range begins. `UNTIL` is a local date, `YYYYMMDD`, and that day is included, also for a timed rule.
- `BYMONTHDAY=31`, or a start on the 31st without `BYMONTHDAY`, leaves out shorter months, as RFC 5545 says. The rules that use the last day instead are
  `BYMONTHDAY=-1` and the two lists with `BYSETPOS=-1`.
- There are no occurrences after 31 December 2099, the last date Daybook allows.
- Rule text is strict: upper case, no spaces, each part and each list value once, no plus signs or leading zeros. The order of parts, and of values in a
  list, means nothing. The canonical text has the order `FREQ`, `INTERVAL`, `BYMONTH`, `BYMONTHDAY`, `BYDAY` (from Monday), `BYSETPOS`, `WKST`,
  `COUNT` or `UNTIL`, and leaves out `INTERVAL=1` and `WKST=MO`, which are the defaults.
