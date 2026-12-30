# 004: Time, spec

- **Status:** approved by human, 2026-12-24; closed by the human on 2026-12-25 with one criterion open: hearing the calendar with a screen reader. It was
  still open when phase 4 was closed; the steps are in `docs/specs/005-offline-sync/try-out.md`.
- **Phase:** 3, Time

## Problem

Daybook knows what to do, but not when. The user cannot say that something is due on Friday, or see what a week looks
like. Things that come back, such as rent or a weekly report, must be typed again each time. Dates are also easy to get
wrong: a task must not move to another day because the user travelled, the clocks changed, or a month has 30 days.

## User stories

- As a user, I want to type "Send report tomorrow 5pm", so that a date costs no extra clicks.
- As a user, I want a date without a time when the time does not matter, and an exact time when it does.
- As a user, I want tasks that repeat, so that I do not have to remember to write them down again.
- As a user, I want to move, skip or finish one occurrence without disturbing the others.
- As a user, I want to see my tasks by month, week, day or as a plain agenda, on my phone and on my laptop.
- As a user, I want longer work on a timeline, so that I can see what overlaps.
- As the developer, I want the date rules as shared test cases, so that every Daybook app gives the same answer.

## Words used here

- **All-day date:** a calendar date, such as 5 March, without a time or a time zone.
- **Timed date:** an exact moment, such as 5 March, 17:00 in Budapest.
- **The user's zone:** the IANA time zone in the user's settings, not that of the browser or the server.
- **Occurrence:** one date of a repeating task. Its **original date** is the date the rule gave it; it identifies the
  occurrence, also after the user moves it.
- **Current occurrence:** the earliest one that is not completed or skipped. The one that lists show.

## Acceptance criteria

(Q1) to (Q9) mark criteria that follow from the decisions at the end.

### Dates on a task

- [x] A task can have a due date, all-day or timed to the minute. It can be set, changed and removed in the task detail,
      with the date picker or by typing, and is the same after a reload.
- [x] A task with a due date can also have a start, not after the due date. Both are all-day, or both are timed. Removing
      the due date removes the start and the repeat too, and "Undo" brings all of them back. (Q1)
- [x] An impossible date (30 February), a start after the due date, or a year outside 1970 to 2099 is refused with a
      message, nothing is stored, and what the user typed is kept.
- [x] Rows, board cards, search results and the task detail show the due date: "Today", "Tomorrow" or "Yesterday" where
      they apply, otherwise the date, with the time if it has one.
- [x] An open task is overdue when its due moment has passed, or for an all-day date when that day has ended in the
      user's zone. Overdue is said in words, not only in colour.
- [x] "Today" changes at midnight in the user's zone, also in a tab that stays open.
- [x] Subtasks have no dates of their own. (Q6)

### Time zones and daylight saving

- [x] A timed date is stored as an instant in UTC, together with the IANA zone it was entered in. The server's own time
      zone never changes a result: the date tests give the same answers with the server in two different zones.
- [x] An all-day date is the same calendar date in every zone. 5 March is still 5 March after a change from Budapest to
      Los Angeles or Auckland.
- [x] After the user changes the time zone in the settings, a timed task keeps its moment and is shown in the new zone:
      17:00 in Budapest becomes 11:00 in New York. "Today", "overdue" and the calendar use the new zone at once. (Q2)
- [x] A repeating timed task keeps the clock time of the zone it was entered in, across daylight saving: 09:00 every
      Monday in Budapest is 08:00 UTC in winter and 07:00 UTC in summer. Editing its time uses the user's present zone. (Q2)
- [x] A local time that the clocks skip moves forward by the length of the gap: 02:30 on 28 March 2027 in Budapest becomes
      03:30. The user sees the new time before saving. A daily task at 02:30 is at 03:30 on that day only.
- [x] A local time that happens twice means the first of the two: 02:30 on 31 October 2027 in Budapest is 00:30 UTC.
- [x] A day starts at its first existing moment. In zones where midnight itself is skipped, such as Santiago on
      5 September 2027, "today", "overdue" and the calendar still have that day exactly once.

### Repeating tasks: the rule

- [x] A task with a due date can repeat every N days, weeks, months or years (N from 1 to 999), and for weeks on chosen
      weekdays. Months repeat on a day of the month, the last day, a weekday such as "second Tuesday" or "last Friday",
      or the last working day (Monday to Friday; public holidays are not known).
- [x] A repeat never ends, ends on a date (that date included), or ends after a number of times (1 to 999). The first date
      counts, and so do skipped ones.
- [x] The picker says the rule in words and shows the next three dates before saving. The due date is always the first
      occurrence. If it does not fit the chosen rule, it moves to the first date that does, and the picker shows this.
- [x] Rules are kept as RFC 5545 text, using only the parts in the table below. Any other part or value is refused as
      invalid. It is never ignored and never changed into something close.
- [x] A rule set to day 29, 30 or 31 of the month uses the last day in months that are shorter. A yearly rule on
      29 February uses 28 February in other years. After a short month it goes back to its own day: 31 January,
      28 February, 31 March. (Q5)
- [x] "Every 2 weeks" on several weekdays counts weeks from the week start in the settings when the rule was made. Changing
      the week start later does not move any date.

| RFC 5545 part | Supported |
|---|---|
| `FREQ` | `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY` |
| `INTERVAL` | 1 to 999 |
| `COUNT` or `UNTIL` | one of them, or neither |
| `BYDAY` | weekdays with `WEEKLY`; one numbered weekday (`1` to `4`, or `-1`) with `MONTHLY`; `MO,TU,WE,TH,FR` with `BYSETPOS=-1` |
| `BYMONTHDAY` | with `MONTHLY`: one day, 1 to 31 or `-1`, or the lists `28,29` and `28,29,30` with `BYSETPOS=-1`; `-1` with `YEARLY;BYMONTH=2` |
| `BYMONTH` | only `2`, with `YEARLY` and `BYMONTHDAY=-1` |
| `BYSETPOS` | only `-1`, in the two forms above |
| `WKST` | `MO`, `SU`, `SA` |
| Not supported | `SECONDLY`, `MINUTELY`, `HOURLY`, `BYSECOND`, `BYMINUTE`, `BYHOUR`, `BYYEARDAY`, `BYWEEKNO`, and `RSCALE` and `SKIP` (RFC 7529) |

### Repeating tasks: one occurrence and the others

- [x] A repeating task is one task in lists, boards, tag pages and counts, showing its current occurrence. The calendar
      also shows every later one in the visible range, from today on.
- [x] Completing the current occurrence leaves a completed task with that date, its notes and its subtasks as they were.
      The repeating task moves to its next occurrence, and keeps its place in the list and its board column.
- [x] The next occurrence is the first one after the completed one that is not before today. A daily task that was due
      on Tuesday and is completed on Friday is next due on that same Friday. The missed dates are not kept. (Q3)
- [x] An occurrence can also be completed ahead of time from the calendar. The occurrences before it stay open.
- [x] Completing the same occurrence twice, for example in two tabs, gives one completed task and one step forward.
- [x] Completing or skipping the last occurrence of a rule that ends completes the repeating task itself. No extra
      completed task is made.
- [x] "Undo" straight after completing puts everything back as it was. Reopening a completed occurrence later makes it an
      ordinary open task with its old date, which does not repeat. The repeating task does not change.
- [x] "Skip" passes over one occurrence, offers "Undo", and puts nothing in the trash.
- [x] Changing the date or time of a repeating task asks: "Only this one", or "This and all later ones". The first
      changes that occurrence alone, and the rule goes on as before. (Q4)
- [x] "This and all later ones" from an occurrence that is not the current one splits the task in two: the old one ends
      before it, and a new repeating task starts there, with the same title, notes, priority, tags and subtasks.
      If the rule ends after a number of times, the new task gets the times that are left.
- [x] If "This and all later ones" moves to a weekday that the rule does not have, the rule changes too. With one weekday in the
      rule, Daybook suggests the new one and shows it before saving. With several, the user picks the weekdays.
- [x] If changing the rule or time of later occurrences would undo dates that the user moved one by one, the question says
      how many. An occurrence already completed does not come back.
- [x] Title, notes, priority, tags, list, column and place belong to the whole repeating task: changing them asks nothing
      and changes every open occurrence. Completed ones keep what they had. (Q4)
- [x] "Delete" offers "Skip this one", "End before this one" (not on the current occurrence) and "Delete the task".
      Ending offers "Undo". Completed occurrences stay in every case.
- [x] Removing the repeat keeps the task with the date of its current occurrence.

### Repeating tasks with subtasks

- [x] Ticking a subtask counts for that occurrence only. The next occurrence starts with every subtask open.
- [x] Adding, renaming, reordering or deleting a subtask counts for every open occurrence. Completed ones do not change.
- [x] Completing an occurrence completes its open subtasks, as for any task. Completing every subtask does not
      complete it.

### Typing dates

- [x] In the "Add a task" field of a list, board or calendar, a date phrase is recognised while typing. The words are
      quoted below the field, with the date they mean in full ("Thu 4 March 2027, 17:00"). A screen reader hears it once,
      when typing pauses.
- [x] Pressing Enter saves the date that is shown and takes the words out of the title. The title "Send report tomorrow
      5pm" becomes "Send report".
- [x] A wrong guess can be dismissed before saving, by mouse, touch or keyboard: the words stay in the title, and the same
      words are not recognised again in that field. After saving, a message offers "Keep as text", which puts the title
      back as typed and removes the date.
- [x] If nothing but the phrase was typed, the text is the title and there is no date. If there are several phrases, the
      last one counts and the others stay in the title.
- [x] Editing a title later never changes a date. The date field in the task detail understands the same phrases.
- [x] The phrases in the table below, in English and in upper or lower case, give these results. What is not understood
      gives no date and no error. (Q8)

The table assumes Wednesday 3 March 2027, 10:00, and a week that starts on Monday.

| Typed | Means |
|---|---|
| `today`, `tomorrow` | 3 March, 4 March, all-day |
| `tomorrow 5pm`, `tomorrow at 17:00` | 4 March, 17:00 |
| `5pm tomorrow`, `at 17:00 on friday` | 4 March, 17:00; 5 March, 17:00 |
| `11am`, `noon` | today, 11:00 and 12:00 |
| `5:30pm`, `5 pm`, `5:30 pm` | today, 17:30, 17:00 and 17:30 |
| `9:00` | tomorrow, 09:00, because 09:00 has passed today |
| `friday`, `next friday` | 5 March; 12 March (the Friday of next week) |
| `wednesday` | 10 March: a weekday never means today |
| `next week`, `next month` | Monday 8 March; 1 April |
| `in 3 days`, `in 2 weeks`, `in 30 minutes` | 6 March; 17 March; today 10:30 |
| `5 mar`, `march 5`, `5 march 2027`, `2027-03-05` | 5 March 2027 |
| `sept 5`, `5 sept` | 5 September 2027 |
| `on tues`, `on thurs` | 9 March; 4 March |
| `2 mar` | 2 March 2028: without a year, the next one |
| `29 feb` | 29 February 2028 |
| `every day`, `every weekday at 8:30` | from 3 March; Monday to Friday, from 4 March 08:30 |
| `every monday`, `every mon and thu` | from 8 March; from 4 March |
| `every 2 weeks`, `every month on the 31st` | from 3 March; the last day of each month, from 31 March |
| `every last friday`, `every year on 5 mar` | from 26 March; from 5 March |
| `every day until 30 june`, `every day for 10 times` | with an end |
| `5/3`, `at 5`, `sun`, `may`, `midnight` | nothing: each can mean two things, or is an ordinary word |

Short weekday names, also "tues" and "thurs", count only after "every", "next" or "on". A month name counts only with a day number.

### Calendar views

- [x] The calendar has six views: month, week, day, three days, agenda and timeline. The view and the date are in the
      address, so Back and a reload work. "Today", "Previous" and "Next" are in every view.
- [x] Weeks start on the week start in the settings. Days, times and the "now" line use the user's zone.
- [x] Each view shows the open and the completed tasks with a date in its range, from every list, and none from the trash.
      All-day tasks come before timed ones; equal times keep the same order on every load.
- [x] A task with a start is shown over its whole time. A timed task without a start is shown at its due time. (Q1)
- [x] On a day when the clocks change, week, day and three-day views show every task of that day once, at its own time.
- [x] No task is silently hidden: a day with more tasks than fit says how many more, and opens them.
- [x] A day or time slot can be chosen to add a task there. Opening a task shows the same task detail as elsewhere.
- [x] A task can be dragged to another day or, where there are hours, to another time in steps of 15 minutes. Dragging an
      all-day task to another day keeps it all-day. If it cannot be saved, it goes back and a message says so. Everything
      that dragging does can also be done with "Change date", without dragging (WCAG 2.2, 2.5.7).

| View | From 1024px | At 360px |
|---|---|---|
| Month | a grid of weeks with task titles | the same grid with the number of tasks for each day; the chosen day's tasks are listed below |
| Week | seven columns with hours, all-day tasks on top | all seven days to choose from, with the hours of one day |
| Three days | three columns with hours | the same, with narrower columns |
| Day | one column with hours | the same |
| Agenda | a list: "Overdue" first, then day by day from today, empty days left out | the same |
| Timeline | days across, a bar for each task from start to due, grouped by list | the same, scrolling sideways inside its own area |

- [x] Every view works at 360px without the page itself scrolling sideways, in light and dark mode. `ui.md` has the design.
- [x] Every view works with the keyboard only. In the month view and the date picker, the arrow keys move by day and week,
      Home and End to the ends of the week, Page Up and Page Down by month, and Enter chooses, as in the W3C's date picker
      example. The grid is one stop for Tab.
- [ ] A screen reader hears each day with its full date and number of tasks, and each task with its title, time, and
      whether it is done, overdue or repeating. Changing the range announces the new one. Agenda has everything the other
      views have, as headings and lists.

### With the rest of the app

- [x] A date never changes the manual order in a list or board, and moving a task in a list never changes its date.
- [x] A task moved to the trash leaves the calendar. Restoring it brings back its dates, its repeat and the occurrences
      that were changed or skipped. A date that has passed meanwhile is shown as overdue, not changed.
- [x] Deleting or restoring a list does the same for all its tasks.
- [x] A tag page and the search show a repeating task once, however often it was completed. Its completed occurrences are
      in the list's "Completed" section and in the calendar. Dates are not searchable words.
- [x] Tasks from before this phase have no date and work as before.

### Speed

Measured on the data of spec 003, with 3,000 of the 10,000 tasks dated and 300 of them repeating.

- [x] The database query behind each view runs in under 50 ms and uses an index, with the plan recorded in the repo.
- [x] A request asks for at most 366 days, and a rule is never worked out beyond the range asked for. Occurrences in 2099 of
      a daily rule from 2000 take under 50 ms.

### Isolation and consistency

- [x] Every new service function takes `userId` and has a case in the two-user isolation test. Another user's id is
      answered exactly like an id that does not exist.
- [x] Completing an occurrence, splitting a repeating task and changing later occurrences are saved completely or not at
      all. A test forces a failure halfway and finds nothing changed.

### Shared test cases

- [x] `contracts/test-vectors/timezones/` covers normal, skipped and repeated times in at least Budapest and New York, a
      gap at midnight (Santiago), a gap of 30 minutes (Lord Howe Island), and a zone without daylight saving.
- [x] `contracts/test-vectors/recurrence/` covers every row of the rule table, all-day and timed; clock changes in both
      directions; months of 28 to 31 days; 29 February; both kinds of end; `WKST`; a range that starts years after the
      rule; refused rules; and the next occurrence after a late completion.
- [x] The phrase table above is a set of shared cases too, each with "now", zone and week start.
- [x] The web app's own tests run every shared case. The names of the example cases stay as they are, and
      `contracts/CHANGELOG.md` has the change.
- [x] Property-based tests check for random rules, zones and dates: occurrences only go forward, none is given twice, and
      two neighbouring ranges together give the same as one large range.

## Notes for the plan

Not decided here. The plan or an ADR decides.

**Occurrences: work them out on read, or store them ahead?**

| Option | For | Against |
|---|---|---|
| 1. Work out on read. Store the rule, and a row only for an occurrence the user touched | endless rules cost nothing; changing a rule writes little | every reader needs the same logic; the calendar cannot sort or page in SQL alone |
| 2. Store all occurrences some months ahead | simple queries; each occurrence is a plain row | needs a job to add more (the scheduler comes in Phase 5); changing a rule rewrites many rows, and sync sends them all |
| 3. Store only the current one and move its date on | the smallest | no future occurrences in the calendar, no history |

Recommended: option 1. It fits offline apps, which have the rule and the shared test cases. Phase 5 then plans one reminder
at a time, as ARCHITECTURE.md already says. Such a choice needs an ADR.

- **All-day storage.** ARCHITECTURE.md plans `due_at timestamptz` with `due_is_all_day`. An instant alone cannot hold "the
  same date in every zone". A separate date column avoids that. The plan then corrects ARCHITECTURE.md, and the example
  in `contracts/sync-protocol.md` needs an all-day form.
- **For Phase 4:** two devices can complete the same occurrence offline. Its identity (task and original date) must lead both to
  the same completed task, although each device makes its own UUIDv7 ids. A split must survive this too.
- **For Phases 5, 7 and 8:** reminders need "the next occurrence after this moment"; the API and calendar feeds need the rule,
  the zone and the original date. RFC 5545 identifies one occurrence by its original start (`RECURRENCE-ID`).
- **RFC 5545 on skipped times.** Section 3.3.10 says in one place to leave out a time that does not exist, and in another
  to read it with the offset from before the gap. Verified erratum 4271 settles it: only impossible dates are left out. That
  matches the policy already in `contracts/test-vectors/timezones/`.
- **Libraries** for dates, rules and phrases were not compared. Each new one needs a reason (AGENTS.md).

## Out of scope

- Reminders, notifications and the daily digest (Phase 5). A due date makes no sound yet.
- Offline use and sync (Phase 4). Habits, countdowns, focus sessions and the Eisenhower matrix (Phase 6).
- Calendar feeds, Google Calendar, and showing or importing events from other calendars (Phase 8).
- Sorting or filtering a list by date, saved filters, and dragging tasks without a date from a list into the calendar.
- Repeating from the day of completion (Q7), several times a day, rules with several dates by hand, public holidays, and
  calendars other than the Gregorian one.
- Times that stay on the clock wherever the user is, a different zone chosen for one task, and choosing the second of two
  repeated times.
- Noticing that the browser's zone differs from the settings. The settings zone changes only when the user changes it.
- Phrases in other languages, and phrases for tags, lists or priority.
- Dependencies between tasks on the timeline, and progress in percent.

## Open questions

None. On 2026-12-24 the human accepted every recommendation below, and the smaller choices after them.

1. **Can a task have a start as well as a due date?** Without one, a timeline has only points, and the week view cannot
   show how long something takes. It changes the data, the repeats and the contracts, so adding it later costs more.
   *Recommended: yes, optional.* The other way is to drop the timeline and have due dates only.
2. **What happens to timed tasks when the user changes time zone?** They can keep their moment (a call at 17:00 in Budapest
   is at 11:00 in New York) or their clock time (17:00 stays 17:00). *Recommended: keep the moment, and repeating tasks keep
   the clock of the zone they were made in.* It is right for anything with other people, and nothing is rewritten. The cost:
   after moving for good, daily routines must be edited. A "move my repeating tasks too" choice could come later.
3. **What happens to missed occurrences?** One overdue task that jumps to today or later when done, or one task for every
   missed date. *Recommended: one task, and today still counts.* Nobody waters plants five times to catch up. The cost:
   the app does not show which dates were missed. Phase 6 has habits for that.
4. **What can be different in a single occurrence?** Only its date, time and ticked subtasks, or also title, notes, priority
   and tags. *Recommended: only date, time and subtask ticks.* Then a title or note can be changed without a question each
   time, and there are fewer conflicts to solve in Phase 4. The cost: no notes for one future occurrence only.
5. **What does "monthly on the 31st" do in April?** RFC 5545 leaves April out. *Recommended: use the last day of the month.*
   Rent must not be forgotten for a month. It can be written in standard RFC 5545, so other calendars can read it.
6. **Can subtasks have their own dates?** *Recommended: not in this phase.* With repeating tasks, their dates would have to move
   along with every occurrence. It can be added later without changing what is stored.
7. **"Three days after I finish it": now or later?** RFC 5545 has no such rule, so it would be Daybook's own addition, also in
   the contracts and calendar feeds. *Recommended: later, as its own small spec.*
8. **Is English enough for typed dates, and may `5/3` be left out?** *Recommended: yes to both.* The app is in English, and each
   language needs its own words and test cases. `5/3` is 5 March or 3 May, and a wrong date is worse than none.
9. **Is a "Today" page needed?** *Recommended: no separate page.* The agenda starts with "Overdue" and "Today", and the sidebar
   links to it. A second page would show the same tasks.

**Smaller choices in this draft,** to change if they are wrong: when a task has a start, the rule sets the due date and the
start keeps its clock time and its distance in days to it; completed tasks stay visible in the calendar; "multi-day" is three days; dates and times
are written as is usual for the browser's language.
