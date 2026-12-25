# Shared test vectors

Input and expected output for the logic every Daybook app must compute identically. Each app's test suite loads
these JSON files and checks its own implementation against them. If a vector fails in one app, that app is wrong
(or the vector is, and the fix goes here first).

## Folders

| Folder | Covers |
|---|---|
| `recurrence/` | repeat rules: which are allowed, their dates, and their moments in a time zone |
| `phrases/` | typed dates, such as "tomorrow 5pm": what they mean, and the title without them |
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

The `example.json` files show the shape.

## Clocks and merging

The rules are in `sync-protocol.md`.

| File | `input` | `expected` |
|---|---|---|
| `hlc/order.json` | `hlcs` | `sorted` |
| `hlc/next.json` | `latest` (or `null`), `now` in milliseconds, `deviceId` | `hlc` of a new change |
| `hlc/refused.json` | `text` | not a clock |
| `hlc/ahead.json` | `hlc`, `latest`, `now`; only for the server | the `hlc` that counts |
| `merge/fields.json` | `entity`, its `clocks` by group, and a `change` | what it sets (`fields`, `tags`), the new `clocks`, and the groups that `lost` |
| `merge/any-order.json` | `entity`, `changes` | `fields` and `tags` at the end, for every order, and with a change repeated |
| `merge/refused.json` | `entity`, `change` | invalid |
| `merge/notes.json` | `current` notes, `change` with `basedOn` | `keep`: the text for an earlier version, or `null` |

The clock of a tag of a task is under `tag:<tag id>`.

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

## Phrases

Dates and repeats typed in English. The phrases are in the table under "Typing dates" in `docs/specs/004-time/spec.md`. This folder has no `example.json`.

Every `input` has `text`, `now` (UTC), `tz` and `weekStart` (0 is Sunday, 1 Monday, 6 Saturday).

| File | `expected` |
|---|---|
| `dates.json` | `dueDate`, or `dueAt` with `timeZone`, as in `sync-protocol.md`. The whole text is the phrase, as in a date field |
| `titles.json` | the same, with `phrase`, as it was typed, and `title`. Without a phrase, `phrase` is null and `title` is the text |
| `repeats.json` | as `dates.json`, for phrases with "every": the dates are those of the first occurrence, and `rrule` is the canonical rule |
| `repeat-titles.json` | as `titles.json`, with `rrule`, which is null if the phrase is a date only |
| `nothing.json` | `phrase`, always null: no date, neither from a title nor from a date field |

- Only what the table shows is understood, in upper or lower case. The words of a phrase have only spaces between them; a comma may stand between a day and the time after it.
  `,.;:!?` may follow a phrase. A word joined to anything else, as in "tomorrow's" or "(tomorrow)", is another word.
- A phrase is a day, a time, a day with a time directly before or after it, or "in 30 minutes". "on" before a weekday or a date and "at" before a time belong
  to it.
- Two times around one day ("5pm tomorrow 6pm") and a time between two days ("friday 5pm tomorrow") are not clear, and give nothing. So do "march 5 april" and
  "march 5 pm".
- "am" and "pm" may follow the hour or the minutes, with or without a space. 12am, and every time from 12:01am to 12:59am, gives nothing, like "midnight".
- Short names are the first three letters, and "sept", "tues" and "thurs".
- Numbers after "in" go from 1 to 999. A year is optional in "5 march" and "march 5".
- A time alone is today if it is still ahead, otherwise tomorrow. With a day, it is on that day, also if it has passed.
- "next week" is the first day of the next week, and "next friday" the Friday in it. Weeks begin on `weekStart`. A date without a year is today or later.
- "in 30 minutes" counts real minutes from the present minute, without its seconds. Clock times follow the rules under "Time zones".
- A date that does not exist, or is outside 1970 to 2099, gives nothing. A time next to it gives nothing either, nor next to other words for a day that are
  not understood: `5/3`, `5th`, "sun", "thurs", "may", "last friday", "next year", "in 2 months", "yesterday", "tonight", "midnight".
- The last phrase in a title counts. The spaces around it go, with one left between two words. At the start of a title, the punctuation after it goes too.
- If only punctuation would be left, there is no phrase.

Phrases with "every":

- After "every" comes "weekday" (Monday to Friday), one or more weekdays with a comma or "and" between them, "last" and a weekday (of the month), or a unit: "day",
  "week", "month", "year", or 1 to 999 of them. "on" may follow a unit: weekdays after weeks, "the 31st" after months, a date without a year after years.
- Then a time, and an end ("until" and a day, "for 10 times"), in either order. The time may also stand before "every".
- The first occurrence is the first date from today on that fits, or the next one if its time has passed. So "every wednesday" can start today, although "wednesday"
  alone never means today. "every 2 weeks", "every month" and "every year" repeat on the day on which they start.
- From the 29th on, shorter months use their last day, and 29 February becomes the last day of February.
- `WKST` is `weekStart`, in every rule.
- A repeat that is not understood, that goes on in a way that is not ("every day except sunday", "every monday or tuesday", "every month on the 1st and the 15th", also after a comma), that ends before it starts, or that is directly next to another date gives
  nothing for the whole text. A date from part of it would be wrong.
