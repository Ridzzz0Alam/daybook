# 007: Productivity tools, spec

- **Status:** approved by human, 2026-12-30, with every recommendation at the end and three clarifications: skipping a week, one press adds one, and when the long break comes
- **Phase:** 6, Productivity tools. It comes before phase 5 (reminders), which the human postponed.

## Problem

Daybook knows what to do and when, but not how the work goes. It does not help to start and stay with one task, to keep up something that has no end, such as reading every day, to see what matters
most among a hundred tasks, or to look back at a week.

## User stories

- As a user, I want a timer for focused work on one task, so that I start, and take breaks.
- As a user, I want to tick off habits and see how long I have kept them up.
- As a user, I want to see what is urgent and what is important, so that I choose the right thing first.
- As a user, I want to know how many days are left until something I look forward to or prepare for.
- As a user, I want to see what I did in a week, month or year, with numbers I can trust.

## Words

- **Session:** one stretch of focused work, with a start, an end, and perhaps a task. A **break** is not a session.
- **Check-in:** one tick on a habit, for one day.
- **Due day:** a day on which a habit is planned. **Streak:** how many due days in a row were done, up to now.
- **The user's zone:** the time zone in the settings, as in spec 004. "Today" is always the day there.

## Acceptance criteria

(Q1) to (Q7) mark criteria that follow from the questions at the end. The human accepted all recommendations.

### Focus timer

- [ ] The user can start a session from the page "Focus" or from an open task, with or without a task. It can be paused, continued and ended.
- [ ] A session is 25 minutes, a break 5, and a long break 15. The settings can change each, from 1 to 180 minutes. A change does not touch a session that is running.
- [ ] The long break comes after every fourth **finished** session of the day: the 4th, the 8th and so on. A session that was ended early does not count for this. The count starts again at midnight in the user's zone, and a session belongs to the day on which it ended. The page shows how many are left until the long break.
- [ ] After a session the break is offered, and after a break the next session. Neither starts by itself.
- [ ] The time left is right after the computer slept, the tab was in the background, the page was loaded again or closed, and without a connection.
- [ ] The time left is in the title of the browser tab and in the frame of every page of Daybook, from where the timer can be opened.
- [ ] At the end there is a sound, which can be switched off, and a message on the page. In an open tab in the background it comes at most 5 seconds late, if the computer is awake. (Q2)
- [ ] If Daybook was closed at the end, the session counts with its planned length, and Daybook says so when it is opened. (Q2)
- [ ] A session that is ended early counts with the minutes that were worked, and is marked as not finished. Below one minute it is not kept. Pauses never count. (Q1)
- [ ] A pause of more than 12 hours ends the session at the moment of the pause.
- [ ] There is one timer for each user. Other devices show it within a minute, and can pause and end it. Starting another one ends the first.
- [ ] If two devices without a connection each ran a timer at the same time, the earlier session ends where the later one starts, so no minute counts twice.
- [ ] The page lists the sessions of each day with their task. One can be deleted, made shorter, or given another task. "Undo" brings it back.
- [ ] An open task shows how much time was spent on it. For a repeating task that is the time of this occurrence, and it stays with the occurrence when it is completed.

### Habits

- [ ] A habit has a name, a colour, and a plan: every day, on chosen weekdays, or a number of times a week (1 to 6). It can have a goal for each day, such as 8 glasses; without one, a single tick is enough. (Q3)
- [ ] The page "Habits" shows today's habits first, and the last seven days.
- [ ] Without a goal, one press ticks the day, and pressing again takes it back.
- [ ] With a goal, each press adds one ("3 of 8") and never takes anything away. A button next to it takes one off, down to 0, and "Undo" is offered after each press. The day is done when the goal is reached, and more can be added after that.
- [ ] Any earlier day can be ticked later, but no day after today.
- [ ] For a habit on every day or on weekdays, a day can be marked as skipped, for example when ill. It neither breaks the streak nor adds to it. (Q4)
- [ ] For a number of times a week there are no due days, so a single day cannot be skipped, only **the whole week**. It neither breaks the streak nor adds to it. If the number was reached all the same, the week counts as done. (Q4)
- [ ] The streak counts due days that were done. Other days do not break it. Today breaks it only when it is over. For a number of times a week, it counts weeks, and this week breaks it only when it is over.
- [ ] A tick on a day that is not a due day counts in the total, not in the streak.
- [ ] The table below is a set of shared test cases.
- [ ] A check-in belongs to the calendar day on which it was made in the user's zone, and stays there when the zone changes. A day when the clocks change is one day like any other.
- [ ] A changed plan or goal counts from today on. Earlier days are judged by the plan that they had.
- [ ] Two devices that tick the same habit on the same day without a connection: a habit without a goal is ticked once, with a goal both ticks count.
- [ ] A habit can be archived: it leaves the page, and keeps its history. Only an archived one can be deleted for good, after a question and with a connection.
- [ ] Habits can be put in any order, also by keyboard.

The habit is planned for Monday, Wednesday and Friday. Today is Friday, not ticked yet.

| Mon | Wed | Fri (today) | Streak |
|---|---|---|---|
| done | done | open | 2 |
| done | done | done | 3 |
| done | missed | open | 0 |
| done | skipped | open | 1 |
| done, and Tuesday too | done | open | 2 |

The habit is planned 3 times a week. This week is not over.

| Three weeks ago | Two weeks ago | Last week | This week | Streak |
|---|---|---|---|---|
| 3 | 3 | 4 | 1 | 3 weeks |
| 3 | 3 | 4 | 3 | 4 weeks |
| 3 | 2 | 3 | 1 | 1 week |
| 3 | skipped, 1 | 3 | 0 | 2 weeks |
| 3 | skipped, 3 | 3 | 0 | 3 weeks |

### Matrix

- [ ] The page "Matrix" shows the open tasks of all lists in four fields: urgent and important, important, urgent, neither. No task is in two fields, and subtasks are left out.
- [ ] **Important** means a priority of medium or high. **Urgent** means overdue, or due today or tomorrow. The page says this rule in words. (Q5)
- [ ] A repeating task is there once, with its current occurrence. A task moves to another field by itself when its date or priority changes, or at midnight.
- [ ] In a field, tasks go by due date, then by priority, then by title. A long field says how many there are and shows them all by scrolling.
- [ ] Moving a task to an important field gives it a high priority, and out of one a low priority. If a move would change how urgent it is, Daybook asks for the date and changes nothing without an answer. (Q5)
- [ ] Moving works with the mouse, by touch, and without dragging. "Undo" takes it back.
- [ ] A task can be opened, completed and added here as in a list. The page can show all lists or one.

### Countdowns

- [ ] A countdown has a title of up to 200 characters, a date, a colour, and can repeat every year. It is separate from tasks. (Q6)
- [ ] It says "12 days left", "Tomorrow", "Today" or "3 days ago", counted in calendar days in the user's zone. The number changes at midnight, also on days when the clocks change.
- [ ] One that repeats every year goes on to the next year on the day after. 29 February counts as 28 February in other years, as in spec 004.
- [ ] The next one comes first. Those that are over come last, the latest first.
- [ ] It can be changed and deleted, with "Undo".

### Statistics

- [ ] The page "Statistics" shows a week, a month or a year, and can go back and forth. The week starts as in the settings.
- [ ] **Tasks:** how many were completed on each day, in total, and by list. Every completed occurrence counts, subtasks do not. Reopening a task takes it out again.
- [ ] **Focus:** minutes on each day, number of finished sessions, and the time by list and by task. A session over midnight is split between the two days.
- [ ] **Habits:** for each one how many of its due days were done, its streak now, and its longest.
- [ ] Each number has the one of the period before next to it. For a period that is not over, it is compared with the same number of days.
- [ ] The numbers are always what the tasks, sessions and check-ins say: a test with random data works them out in a second, simple way and gets the same.
- [ ] Tasks in the trash do not count, and come back when restored. The time of a session stays when its task is deleted for good, then as "Deleted task". (Q7)
- [ ] Each chart also has its numbers as a table, and does not depend on colour alone.

### Offline, devices and users

- [ ] Everything here works offline and is sent later, like tasks: timer, sessions, habits, countdowns, matrix, statistics. Only the settings and deleting for good need a connection.
- [ ] After everything is sent and received, all devices and the server hold the same. The simulator of phase 4 covers the new kinds.
- [ ] An open page of the version before keeps its waiting changes and can send them.
- [ ] A user only ever gets their own data. The isolation test covers every new function. Signing out removes all of it from the device.

### What the user sees

- [ ] The sidebar has "Focus", "Habits", "Matrix", "Countdowns" and "Statistics" in a group. The settings can hide each. Hiding deletes nothing.
- [ ] Everything works by keyboard and with a screen reader, and fits 360px in light and dark mode. A screen reader does not hear every second of the timer, but can ask for the time left, and hears the end.
- [ ] An empty page says what it is for and how to begin.

### Speed

With 10,000 tasks, 10,000 sessions, and 20 habits with five years of check-ins:

- [ ] Each page shows within 1 second from the copy on the device, and a tick on a habit within 100 ms.
- [ ] A year of statistics is there within 500 ms.
- [ ] Daybook opens as fast as spec 005 asks for, with this data too.

## What the plan has to solve

Not decided here.

- **Where statistics are worked out.** PLAN speaks of aggregating and caching on the server. Since phase 4 every device has all data, so it could work them out itself, also offline. We measure first, and add a cache only if it is too slow.
- **A timer in a background tab.** Browsers slow down the timers of hidden pages, by up to a minute. The plan has to find a way that keeps the 5 seconds, and try it in real browsers.
- **A clock that is wrong** on one device must not make a session longer. Phase 4 has the rules for that (ADR 0003).
- **Completed occurrences** get a new id on the server (ADR 0014). The time spent has to follow.
- **Many small rows:** five years of check-ins are about 36,000 for 20 habits. The first download and the copy on the device have to bear that.

## Out of scope

- Anything that comes while Daybook is closed: messages at the end of a session, reminders for habits (phase 5).
- Blocking other websites, background sounds, and a timer that counts up.
- Adding a session by hand for work that was not timed.
- Habits and countdowns in the calendar or in lists, habits with units or decimals, and sharing any of this.
- Goals, points, badges, and advice drawn from the statistics.
- Own rules for the four fields of the matrix, and exporting (phase 10).

## Questions for the human

None open. On 2026-12-30 the human accepted every recommendation below, and that sessions cannot be added by hand.

1. **Does a session that is ended early count?** *Recommended: yes, with the minutes worked, marked as not finished.* The strict way is that only full sessions count. That is a stronger push, but 24 lost minutes make the statistics wrong.
2. **What happens at the end of a session?** *Recommended: a sound and a message in the open page; nothing when it is closed.* A message from the system needs the permission that belongs to reminders, so it comes with phase 5.
3. **What kinds of habits?** *Recommended: ticks, and a number for each day (8 glasses), on every day, on chosen weekdays, or some times a week.* Only ticks on every day would be about half the work, but "gym three times a week" could not be kept then.
4. **Can a day be skipped without losing the streak?** *Recommended: yes.* One ill day should not wipe out 100 days. The cost: nothing stops the user from cheating, but only they see it.
5. **What puts a task into the matrix?** *Recommended: what tasks have already: priority for important, due date for urgent.* The other way is a place that the user sets by hand for each task: more freedom, but every task must be sorted, and it goes out of date.
6. **Are countdowns separate from tasks?** *Recommended: yes.* A birthday is nothing to complete. The other way is a mark "count down" on a task: less to build, but every holiday would be a task.
7. **What do statistics say about deleted tasks?** *Recommended: tasks in the trash do not count, but focus time stays.* The other way is to keep a separate number for each day that never changes. Then it no longer matches the tasks that can be seen, and something of a deleted task stays behind.
