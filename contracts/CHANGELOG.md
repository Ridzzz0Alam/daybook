# Contracts changelog

Newest first. Every change to `contracts/` gets an entry.

## Unreleased (0.x, drafts)

- 2026-12-30, 0.8.3: `sync-protocol.md` is no longer a draft: the web app uses it for everything (005-T6). Only its status line changed, no message, rule or shared case.
- 2026-12-26, 0.8.2: new action `removeDates` for a repeating task, so that `undo` can bring its repeat back exactly, with the dates that were moved or skipped (005-T4b). Setting the
  fields still works as before, and nothing else changed.
- 2026-12-26, 0.8.1: made clear when an app whose clock was wrong gives its waiting changes new clocks: after a pull, and later than the latest clock it has received (005-T3).
  Without that, a later change could lose against an earlier one of the same device. Messages, the server and the shared cases did not change.
- 2026-12-25, 0.8.0: the messages of the sync protocol as the server speaks them (005-T2). New: `userId` in a push and a pull, with `409 other_user`; the limits of a push; the check of
  `Daybook-Contracts-Version`; the fields that only the server sets; `completedAt` from the clock. Merge rules made complete: a task that is in the trash only with its list comes back
  when it is moved to another list, all subtasks of a repeating task are open again for the next occurrence, a task
  never goes from one list in the trash to another one there, a task that the user put into the trash stays there when its list comes back, and deleting a folder or a column leaves the clocks of what was in it. No shared case changed.
- 2026-12-25, 0.7.0: the sync protocol as decided in ADR 0003 and spec 005. The clocks and merge rules are final, with real shared cases in `test-vectors/hlc/` and
  `test-vectors/merge/`. New: groups of fields with one clock each, `completed`, `trashed` and `rule` as fields, actions for occurrences, tags as part of a task (no `taskTag`), earlier
  versions of notes, the rule for clocks that are ahead, and `serverTime`. Different from the outline: the trash wins over later changes, the server alone merges, a pull gives rows
  as they are now and not single changes, and the names `changes`, `id`, `results` and `rows` in the messages. The two example cases did not change.
- 2026-12-25, 0.6.0: shared cases for typed repeats, such as "every mon and thu until 30 june", in `test-vectors/phrases/repeats.json` and `repeat-titles.json`, with their rules in
  the README. `nothing.json` got new cases for repeats that are not understood. No case changed, but a text with "every" that gave nothing before can give a date and a rule now.
- 2026-12-24, 0.5.0: shared cases for typed dates in `test-vectors/phrases/`: what each phrase means, the title without it, and texts that give no
  date. The table of phrases in spec 004 grew first, with a time before the day, "5:30pm", "5 pm", "sept", "tues" and "thurs". Phrases with "every" follow
  later. No other file changed its cases.
- 2026-12-24, 0.4.0: the dates of a task in `sync-protocol.md`. New fields `dueDate` and `startDate` for all-day dates, and `startAt` and `timeZone`
  next to `dueAt` for timed ones, with their rules. The five always go together in a mutation, so the example there now has all of them. No merge
  rule and no test vector changed.
- 2026-12-24, 0.3.0: real shared cases for repeat rules in `test-vectors/recurrence/`: dates of all-day and timed rules, the next date after a
  completion, the first date that fits, refused rules and the canonical text. Day 31 leaves out shorter months, and the last day is a rule
  of its own; a rule starts on the next date that fits, whatever its interval; nothing repeats after 31 December 2099; rule text has one strict
  spelling. The example cases did not change.
- 2026-12-24, 0.2.0: real shared cases for time zones in `test-vectors/timezones/`: local time to UTC and back, the start and end of days, and
  which date it is now. The policy for skipped and repeated times and the example cases did not change.
- 2026-12-17: created outlines for the API, sync protocol, native auth and test-vector format.
