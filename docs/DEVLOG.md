# Dev log

Problems hit and decisions made, written as I go. This is the raw material for interview answers, so write
each entry as a short story. Newest on top.

<!-- Template

## YYYY-MM-DD: <title>
**As a user:** what was annoying or broken.
**Problem:** what was actually going on technically.
**Options:** what I considered, with trade-offs.
**Decision:** what I chose and why (link the ADR if there is one).
**Result:** how I verified it (test, metric, before/after numbers).
**What I'd do at scale:** how the answer changes with 1M users.
-->

## 2026-12-30: Closing offline and sync: what measuring found
**As a user:** Daybook should feel instant with ten thousand tasks, and my phone should show what I did on the laptop within a minute.
**Problem:** all tests were green and most numbers were far below their limits. Two things were still wrong. A change in the agenda took up to 170 ms (limit 100). And a page could wait almost
90 seconds for other devices: if it had synced less than 30 seconds before its timer rang, it skipped that turn and waited another whole minute.
**Options:** for the agenda, draw only the visible rows, keep React from drawing unchanged rows again, or make the drawing cheaper. A profile showed that much of the time went into working out
the same dates in time zones, a thousand times after each change.
**Decision:** remember the date text for each task, in a `WeakMap`. This is safe because a task that did not change is the same object and is never changed in place. It is a few lines, and
the other two options touch focus and dragging. The timer now waits only the rest of the minute.
**Result:** 68 ms at most. My first measurement said "0 ms" for the calendar, because it changed a task that was not on the page; I only believed the number after I looked for the new title in
the page. The timer had no test at all, which I found by looking for the test behind each criterion of the spec, one by one. The simulator ran 200 new seeds without a difference.
The review of the whole phase then found what eight reviews of single tasks had not: offline, a user who had just signed in saw the tasks of the one before them. Sign-in, the service worker and the
copy were each right alone. A browser test showed it before I fixed it.
**What I'd do at scale:** measure this on the devices of real users, as percentiles, and not on my laptop.

## 2026-12-30: Taking the old way of saving away
**As a user:** I type a task the moment the page opens. It must be saved, or I must hear that it was not.
**Problem:** since the app works offline, changes are saved on the device. In the first moments there is no copy there yet, and those changes still went to the server. That was a
second way of saving for everything, which set no clocks, so an older change from an offline device could win over it.
**Options:** keep both; block the page until the copy is there; or let changes wait in memory. Blocking makes every start slower. Waiting in memory is fast, but memory is lost with the page.
**Decision:** they wait at a gate. If the copy cannot be opened or downloaded, the gate refuses all of them, and the messages that every failed change already had do the rest, with
"Try again". Nothing waits longer than a minute, and the browser asks before the page closes. A browser without storage can only read.
One detail was easy to miss: the task store sends one change after the other, so only the first of three stood at the gate. Refusing that one let the second start a new download.
Now all that were made before the failure are refused together.
**Result:** browser tests with a slow download, a failed one and blocked storage. The tests for failed saves stayed: they now let the storage of the browser fail, not the server.
**What I'd do at scale:** count how often the gate refuses, by reason. Blocked storage may be more common than I think.

## 2026-12-28: Opening a page that the server never sent
**As a user:** I want to open Daybook in a tunnel, at any address, and see my tasks.
**Problem:** every page is made on the server, with my data in it. Without the server there is no page, and storing the visited ones would keep old, private data in a second place.
**Options:** in ADR 0017. We chose one empty page without data, which draws itself from the copy on the device.
**Decision:** what was hard was not the service worker (about 100 lines) but that the router of Next.js believes it is somewhere else. Saving the settings called `refresh()`, and
the router put the page of the server over ours: the change was saved, but the message was gone and the app was in the document twice. Now nothing refreshes in the frame.
Two things in our own trial were wrong. Its limit of four seconds also cut off pages that had begun to arrive. And a new version deleted the files of pages that were still
open; now each page holds a lock with the name of its build, and the worker only deletes files that nobody holds.
That had a bug of its own, which a browser test found: a page visit during an update made the old worker delete the half-filled store of the new one.
**Result:** browser tests open every kind of address offline, with a session that ended, a sign-out that was interrupted, a server that does not answer, and a new version.
**What I'd do at scale:** count how often the frame is shown while there is a connection. That is the number of visitors for whom the server was too slow.

## 2026-12-28: Signing out when the device has things the server does not
**As a user:** when I sign out on a shared computer, nothing of mine may stay there. And nothing I wrote may be lost without asking me.
**Problem:** the two wishes pull against each other. Changes may still wait, another tab may write one more at the last moment, the connection may be gone, and the tab may be
closed at any step. The session is on the server and the copy on the device, so both cannot end in one step.
**Options:** delete at once (loses changes); refuse to sign out while something waits (then a change that can never be sent keeps the user in); stop all writing, send, ask about
the rest, and be able to go on after a crash.
**Decision:** the last one. A block in the database stops writes in all tabs, but only counts while the tab that signs out holds a Web Lock, which the browser frees when a tab
dies. A note in `localStorage` says whether the session still has to be ended or only the copy to be deleted, and the next page goes on from there. If the user simply went on
working in another tab, the note is taken back: otherwise the next start would have deleted what they wrote since. My own check and the second review both found that one.
**Result:** unit tests with two tabs and with interruptions, browser tests with a second user and an old tab. If something could not be saved, signing out stops and names the task.
**What I'd do at scale:** encrypt the copy with a key that the server gives out for each session, so that ending the session makes it unreadable even if deleting fails.

## 2026-12-26: Changing the source of every screen while the user is typing
**As a user:** I want the app to work without a connection, and not to notice when it starts to.
**Problem:** the page comes from the server, and seconds later the copy on the device is ready. Every screen, every change and every "Undo" has to move over to it, without
losing a change that is on its way or a half-typed title, and for a while both ways have to exist.
**Options:** new screens for the copy (two of everything); wait with the page until the copy is there (slower for everyone, each time); keep the screens and change what is
behind them.
**Decision:** the last one, in two places. The task store takes the copy instead of the server's answers, and one object with all changes sends them to the device instead.
It switches only when the copy was synced after the last change that went to the server. While a change is being saved, the store keeps the copy from before it with the
change on top, as it did with the server, so nothing shows twice and a double click does not complete two dates.
**Result:** the forms, messages and "Undo" kept their code. A test makes the same 80 changes both ways and compares every answer and page. All browser tests run with the copy
and without; those about failing requests run only without, because with the copy there is no request that could fail.
**What I'd do at scale:** switch over a few users at a time, and compare both answers in the background for some of them.

## 2026-12-26: Showing what the server is going to do
**As a user:** I want to see at once what my change does, also offline: a completed occurrence, a list with its tasks in the trash.
**Problem:** the server decides, with SQL. If the device guesses something else, a row jumps when the answer comes.
**Options:** run the server's code in the browser with a database there (exact, but megabytes to load); only show simple changes and wait for the rest (does not work
offline); write the steps again for rows in memory.
**Decision:** write them again, but share all that decides: which change wins, what happens to occurrences, and the checks of the values, which moved from `service/` to
`domain/` for this. A test lets a device do random things, and compares what it showed, field by field and with the clocks, with what the real server made of it. So if one
of the two changes, a test fails. It has one device with a right clock; what other devices do meanwhile is not predicted, and the next sync puts it right. One thing cannot be known: the ids that the server gives to completed copies. Such a row is marked, and nothing can be changed about it until
the real one is there. For "Undo", the device keeps what the task was before, as the server does.
**Result:** with 10,000 tasks, one waiting change takes 2 to 17 ms, 500 take about 50 ms, and 250 new repeats with 250 completed occurrences 270 ms.
**What I'd do at scale:** keep the result and only add the newest change, instead of starting from the confirmed rows each time.

## 2026-12-26: Several tabs, one database, and no tab in charge
**As a user:** I have Daybook open in two tabs. Both should show the same, and nothing should be saved twice.
**Problem:** the usual way is to choose one tab as the leader that syncs and tells the others. But phones put tabs to sleep without a word, also the leader, and a new leader needs
to know what the old one had in memory.
**Options:** (1) a leader with a sign of life. (2) A SharedWorker: one place for all tabs, but not in Chrome on Android. (3) No leader: everything that matters is in the database, and any
tab can do the next sync.
**Decision:** (3). A Web Lock lets one tab sync at a time, which only saves requests. What keeps the data right is that rows are stored together with their cursor, and only if the
cursor is still the one that was asked with. So a lock can be taken from a tab that sleeps, and if that one wakes up, its late answer is dropped.
**Result:** the simulator now runs the browser's own code with lost requests, closed browsers and a clock that is a day ahead. Breaking the code on purpose in five ways showed two gaps
in the tests, which are closed. With 10,000 tasks: the first download takes 1.7 s at 10 Mbit/s without blocking the page, a change is stored in 2 ms, and
reading everything takes about 10 ms. The test data repeats itself, so it was compressed more than real tasks would be.
**What I'd do at scale:** a push message from the server instead of asking every minute.

## 2026-12-25: Numbers for "what changed since" that cannot be missed
**Problem:** a device asks for everything after the last number it saw. With a `bigserial`, number 8 can be committed before 7. A device that read 8 never asks for 7 again, and
that change is lost for it without any error.
**Options:** (1) a time or `bigserial`, and reading a little back: only makes it rarer. (2) A counter for each user, locked when the transaction starts: correct, but it
turns the order of locks around for services that lock lists first, so two of them can wait for each other. (3) The same counter, locked last.
**Decision:** (3). Triggers only mark the rows. A deferred trigger takes the number at the commit, when nothing else will be locked. All rows of a transaction get one number,
so the cursor also says which row of it came last.
**Result:** a test with 40 overlapping transactions never sees a lower number after a higher one. One change costs about 1 ms more. Changing 10,000 rows at once takes 0.9 s
instead of 0.4 s on the laptop, which only emptying or moving a huge list does.
**What I'd do at scale:** read the database's own log (logical replication) instead of triggers, or one counter for each shared list, so that people in different lists do not wait.

## 2026-12-25: A finger that wants to scroll, on a page full of things to drag
**As a user:** on my phone I want to move a task to another time by dragging, but scrolling the day must not take tasks along.
**Problem:** both begin with a finger on a task. Only time tells them apart, and how long is right cannot be found on a desktop.
**Options:** the 120 ms of our lists, for consistency; a handle on each task, which has no room in a week; an "edit mode"; or no dragging by touch, because "Change date" does the same.
**Decision:** first a page with made-up tasks and three hold times, tried on a real phone. 120 ms felt fastest, but took tasks along while scrolling. 250 ms did not, so the
calendar has 250. In lists only the handle drags, so they keep 120. Dragging uses pointer events and no library: the one we have moves items between lists and knows no hours.
**Result:** the trial also showed that Chrome holds back the first `touchmove` events for about 15 pixels, which is exactly one step of 15 minutes. `pointermove` has all of
them. E2e tests drag by mouse and by touch, and a property test checks that a moved task keeps its length in four time zones, also when the clocks change.
**What I'd do at scale:** measure on real devices how often a drag is taken back within seconds, and choose the time from that.

## 2026-12-25: The address that Next.js remembered was not the address in the browser
**As a user:** in the calendar I reload the page, go Back and choose another view. The address changes, but the page does not.
**Problem:** views, dates and the open task are in the query of the address, and only the browser changes them (`history.pushState`). Next.js remembers the query that
the server rendered a page with. After a reload and Back, it asked the server for the page again, found another query than it expected, asked a second time, and from then
on kept the old one. It only shows if the click comes right after Back: in a slow test it was gone.
**Options:** let Next.js do every change of view with its router, which asks the server each time for data that the browser has; keep the state out of the address, and lose
it on reload; or never let Next.js see a query that it could remember.
**Decision:** the last. `src/proxy.ts` rewrites pages under `/app` to the address without the query, and gives the query in a request header. `useAddressQuery` reads
the header while the server renders and the real address in the browser, so both make the same HTML. The price: a page under `/app` cannot use `searchParams`.
**Result:** an e2e test that failed in 7 of 8 runs before, and in none of 8 after. A second test found that an arrow key pressed while the address caught up was lost;
that is fixed too.
**What I'd do at scale:** the same: it is one rewrite for each page request, and no data more.

## 2026-12-24: What to show while a repeating task is being completed
**As a user:** I tick "Water plants". It must feel instant, a double click must not complete two dates, and the message must not promise a date that is wrong.
**Problem:** completing one date makes two things: the task with its next date, and a completed copy. Only the server knows the id of the copy, and whether another tab
was faster. Lists do not even have the rule, because sending every rule with every list would make them heavy for a few repeating tasks.
**Options:** send the rules everywhere and guess the whole result in the browser, with a temporary copy that is exchanged later; wait for the server and show
nothing until then; or show at once only what is certain.
**Decision:** the last. The box is checked at once and takes no more presses. After the server's answer, and 600 ms at least, the next date and the copy show together, in one step.
The store got a second kind of change for this: one whose answer replaces the guess. Skipping makes no copy, so where the rule is known the next date shows at once.
**Result:** unit tests for two presses, a failure, "Undo", the last date and an answer that differs from the guess. The row keeps its place and the focus.
**What I'd do at scale:** let the browser choose the id of the copy, as it does for new tasks. Then everything could show at once, also without a connection.

## 2026-12-24: Seven days side by side, read one after the other
**As a user:** I see a week as a table: the days on top, all-day tasks below them, then the hours, and only the hours scroll. With a screen reader I want to
go through it day by day.
**Problem:** the eye reads this in rows and a screen reader reads the page in its own order. Three rows in the page (heads, all-day tasks, hours) would read
seven heads, then all bars, then all hours. On top of that, the days need not have the same hours: on some the clocks change.
**Options:** rows, joined to their days with ARIA attributes; a real table, in which a bar over three days and tasks between two hours do not fit well; or one
part of the page for each day, from its head to its last hour, that only looks like rows.
**Decision:** the last. The head and the all-day tasks of each day are `sticky`, and as all of them are equally high, they look like one row. Earlier days are drawn above
later ones, so that a bar can reach over its neighbours. Each day counts its own minutes, and a day with other hours shows them in its column. Left and Right
keep the time on the clock and not the row: from 14:00 I come to 14:00, also where that is one row further down.
**Result:** unit tests for weeks with a clock change in both directions and at midnight, and for the keys; e2e tests with the keyboard only and with a 25-hour day.
**What I'd do at scale:** the same. With hundreds of tasks in a week, I would draw only the hours in view.

## 2026-12-24: Drawing a day that has 25 hours
**As a user:** on the day the clocks go back, a task at the second 02:30 must not cover the one at the first 02:30.
**Problem:** the usual way to draw a day is 24 rows, with a task placed by the hour and minute on its clock. Then the two tasks are in the same place, and in
spring there is a row for an hour that does not exist. Some zones even change at midnight, so their day has no 00:00.
**Options:** always 24 rows and a special case for each kind of day; or place everything by how many minutes have passed since the day began.
**Decision:** the second. The first and the last instant of a day come from the functions of ADR 0013, and everything in between is a subtraction. The clock is only
used for the names of the hours. An hour that happens twice has its offset in its name, such as "02:00 GMT+1".
**Result:** unit tests for days of 23, 24 and 25 hours and for one without a midnight, and a property test that tasks side by side never overlap. The week view can use the
same functions.
**What I'd do at scale:** the same. It is arithmetic in the browser for the tasks of one day.

## 2026-12-24: Arrow keys and the Back button
**As a user:** I hold an arrow key to go through a month. Back should then take me to where I was before, not one day back.
**Problem:** the chosen day is in the address, so that a reload and a link keep it. But browsers limit how often a page may change its address, and a held key
does it 30 times a second. The address also reaches React a moment later, while the focus has to move at once.
**Options:** a new entry in the history for every day, as for the buttons; keep the day out of the address, and lose it on reload; or show the day at once and
let the address follow.
**Decision:** the last. The address follows 150 ms after the last key and replaces the entry. Buttons still make a new one, and first save the day that the keys had come to.
**Result:** an e2e test goes through the month by keys, opens a day and goes back twice.
**What I'd do at scale:** the same. I would also wait with loading until the keys pause, if the requests became expensive.

## 2026-12-24: Who decides which tasks a calendar shows?
**As a user:** when I complete or move a task in the calendar, it must be in its new place at once, and the same everywhere else in Daybook.
**Problem:** the server knows which tasks are on a day, but the browser has changes that are not saved yet. A list of ids from the server would be wrong
after every click. And a task can become overdue while I look at it, without any request.
**Options:** ask the server again after each change, which is slow; keep the server's list and patch it for every kind of change; or let the browser
work out the days itself from the tasks that it knows.
**Decision:** the last. The rules for days, order and "overdue" are pure functions that the server and the browser share. The server's answer only makes
sure that the browser has every task of the range. The first days are fetched by the browser too, as in the search: one path instead of two, for one more
round trip when the page opens. "Load 30 more days" reads the whole longer range again, which is simpler than joining parts that are of different age.
**Result:** unit tests for the rules, the texts and the merging. Integration and e2e tests for the edges of a range, moving through the periods, and midnight.
**What I'd do at scale:** send the first days with the page, and fetch only the added days. With thousands of tasks in a range, draw only the rows in view.

## 2026-12-24: Taking back a date that was a wrong guess
**As a user:** I add "Watch Freaky Friday", and Daybook takes a date from it that I did not mean. One click must give me my words back.
**Problem:** the title and the date must go back together, but only if neither was changed meanwhile, perhaps in another tab. Changes of dates take the lock
on the list. Changes of titles do not, so checking the title first and writing it afterwards would leave a gap between the two.
**Options:** two ordinary changes from the browser, one of which can fail; send the old title and date along and compare both, which needs no snapshot but is a
second kind of undo; or the snapshot that removing a date already uses.
**Decision:** the snapshot, saved with the new task. Any later change of dates deletes it. It also has both titles, and one `update` with the
saved title in its condition checks and writes, so Postgres itself decides who came first.
**Result:** integration tests for each kind of later change, for a rename at the same moment and for a failure halfway; e2e tests with two tabs and with a failed save.
**What I'd do at scale:** the same. Snapshots that nobody can use any more could be deleted after a day.

## 2026-12-24: What time is it, according to whom?
**As a user:** "Today" must be right when the page appears, and still right when I open my laptop the next morning.
**Problem:** the server renders the page a moment before the browser does, in another zone and perhaps on the other side of midnight. If each asks its
own clock, React finds two different texts. And a timer for midnight does not run while a laptop sleeps.
**Options:** show dates only in the browser, so that they appear late; let the server's time count for ever, which goes wrong in an open tab; or start
with the server's time and then go over to the browser's.
**Decision:** the last, with `useSyncExternalStore`: it has one value for the HTML and the first render, and another one after that. Dates of tasks have no
seconds, so the clock ticks at full minutes. Midnight is one of those, and so is the moment when a task becomes overdue. It also looks at the time
when the page or the window comes back.
**Result:** unit tests for the clock and the texts around midnight, and an e2e test with the browser in Los Angeles and the user in Budapest.
**What I'd do at scale:** the same. It costs the server nothing. I would measure how far browsers' clocks are off, because now they are trusted.

## 2026-12-24: What "this and all later ones" means after one was moved
**As a user:** I moved Monday's report to Friday of the next week. Now I end the task before that Friday, and the Monday in between must stay.
**Problem:** an occurrence is identified by the date the rule gave it. Cutting the rule at that date also cut the Monday in between, which
the list was showing. The task then had the date of an occurrence that no longer existed.
**Options:** cut by the original date, as calendar formats do (simple, but it removes what the user sees as earlier); refuse such a change for
a moved occurrence; or cut by the dates that the user sees.
**Decision:** the dates that the user sees. The rule is cut at its first date that does not come before the chosen occurrence. An occurrence
from before the cut that was moved behind it stays where it is, because the user did not choose it.
**Result:** a property test found this, not the table of cases. It makes random changes and lists every date
of the rule to work out the current occurrence in a second way. 4,000 random series pass now.
**What I'd do at scale:** the same. For sync, the split needs an id that two devices would both arrive at, which this id from the client is not.

## 2026-12-24: Testing dates as if the server were somewhere else
**As a user:** a task due on 5 March must be due on 5 March, wherever the server happens to run.
**Problem:** a date bug often shows only when the machine is in another time zone. My laptop has one zone and CI is in UTC, so such a bug can pass
every test. Also, a test that takes its expected values from the code under test proves nothing.
**Options:** run the whole suite twice with another `TZ`; add a Vitest project for each zone, which `--project unit` would leave out; or change `TZ`
inside the test file.
**Decision:** the last. `describeInMachineZones` runs the same tests in Auckland and then in Los Angeles. Node follows a change of `TZ` while it
runs, but not in worker threads, so the helper first checks that the zone really changed. If somebody switches the test pool to
threads, the tests fail instead of quietly testing one zone.
**Result:** the shared cases were written by hand before the code. A script that only uses `Intl` searched every minute for the same answers, and
Windows' own time zone data agreed on all conversions between local time and UTC. Property tests then try random dates in eight zones.
**What I'd do at scale:** run the shared cases on every platform in CI, because each phone and browser brings its own version of the time zone data.

## 2026-12-23: Searching "eggs" did not find "milk/eggs"
**As a user:** I write tasks as "milk/eggs", paste web addresses and note e-mail addresses. I search for any word I can see in them.
**Problem:** Postgres's parser knows paths, hosts, e-mail addresses, versions and HTML tags, and stores each as one word, or drops it. A search
finds the beginnings of words, so only "milk" found that task.
**Options:** map those kinds of words to other dictionaries, but a dictionary gets the whole word and cannot split it; index the text twice, as it is and
split; use trigrams (`pg_trgm`), with a larger index and no order of title before notes; or turn punctuation into spaces first.
**Decision:** the last, with `translate` in the generated column and the same characters in `toTsQuery`. `translate` never depends on settings, so
Postgres allows it there. Words that were joined in the search must be next to each other, so "anna@exa" does not find every "anna".
**Result:** each acceptance case was tried on Postgres before writing code, then kept as a test. Rebuilding the column and its index takes 1.5 s
for 10,000 tasks. drizzle-kit dropped the index with the column and did not make it again, which only reading the migration showed.
**What I'd do at scale:** 1.5 s of a locked table is fine for one user. With millions of rows I would add a second column, fill it in batches, build
its index with `CONCURRENTLY`, and drop the old one in a later deploy.

## 2026-12-23: A board where most cards do not exist, and a drag library that lost them
**As a user:** I move a card to another column by mouse, finger or keyboard, also on a phone and far down a long column.
**Problem:** a board of 5,000 tasks may have at most 200 cards in the page, so columns and cards out of view are not there. The drag library
does not support scrolling areas inside another one, so columns that scroll on their own were not possible. And by keyboard it
refuses to move a card to a place that is out of view, which on a phone is every other column. Scrolling first did not help: each time
new cards come into the page, it looks up the place of the card from the screen again, and the card ended up "outside the board".
**Options:** another library; scroll and then wait some frames before each move, which depends on timing; or no library for the keyboard.
**Decision:** all columns share one scrolling area, and the library does mouse and touch only. By keyboard the board shows its columns with
the card already at the new place, and then scrolls to it. That is a pure function on data (`key-moves.ts`), so it does not matter what is in
view. Every card has the same height, so the place of each is known without measuring. A list still uses the library for the keyboard.
**Result:** with 5,000 tasks in 9 columns, production build, headless Chromium on the laptop, the longest frame of a mouse drag was 16.8 ms at 360px,
33.2 ms at 1280px and 50.1 ms at 2560px, which is just at the limit of 50. At most 136 cards were in the page. E2e moves cards by keyboard at 320, 360 and
1280px, and from card 28 of 40 to a column with one. Timing also found that the board's first query took 1.15 s: joined to the ranked rows,
Postgres expected one row and compared every task with every other. With the ids in an array it takes 30 ms, 20 of them network, without a new index.
**What I'd do at scale:** the same, but with the drag code written on pointer events, so that one model does all three ways of moving.

## 2026-12-23: Search results that are not copies, and what Postgres calls a word
**As a user:** I search, tick a task off, rename it or delete it in the results, and search again before anything was saved. What I see must be right.
**Problem:** a results page that keeps its own copy of the tasks shows old titles after a change, and a search sent while a change is on its way
misses it. Answers can also arrive in another order than the searches were sent.
**Options:** render results on the server for each address; keep the results in the page and patch them after each change; or keep only
the ids and the kind of match, and read the tasks from the task store.
**Decision:** the last. A renamed task shows its new title, a deleted one is gone and comes back in its place after "Undo", without code for
either. Searches go through the store's `read`, which waits for changes that are being saved. A new search aborts the one before it. The
cost: a task that no longer matches stays until the next search, which is also calmer to work in. The address changes with
`history.replaceState`, so typing does not ask the server for the page again.
**Result:** e2e for each of these, with a held-back answer for the order. Trying the words on Postgres before writing code showed a gap:
its parser reads `milk/eggs` and `anna@example.com` as one word each, so "eggs" finds nothing. That needs a migration, which waits
until the tasks made in parallel are merged (T11a, ADR 0011).
**What I'd do at scale:** the search index has no `user_id` in it, so with many users Postgres reads matches of all of them first. I would
add the user to the index (`btree_gin`) or partition by user.

## 2026-12-23: A trash that is always up to date, and a delete that took 8 seconds
**As a user:** I delete a task and open the trash at once. It must be there, and coming back from the trash the task must be in its list.
**Problem:** the browser shows a delete before the server has it, so a trash page rendered on the server can be too old. And for 10
seconds after a change the store ignores what a page says about that task, so a task restored in that time stayed away from its list.
**Options:** wait for the save before every link; refresh the page after each change; or send everything about the trash through the
task store, which already sends changes one at a time and makes reads wait for them.
**Decision:** the store. The trash page is read by the browser after all waiting changes. Restoring answers with the task as the server
has it now, and the store adds that. So "Undo" and "Restore" are the same code, and neither guesses the list or the place. The cost: the trash
page shows its skeleton first, and "Undo" waits for one round trip.
**Result:** e2e deletes, opens the trash without waiting, restores and finds the task in its list. Timing the service with 5,000 tasks
found something the small tests could not: deleting a list for good took 8.5 s. A `not exists` on the parent task became a nested loop,
because Postgres expected one row and got thousands. The rows are now read once and compared in a `Set`: 0.5 s.
**What I'd do at scale:** delete for good in batches from a queue, and only mark the list in the request.

## 2026-12-23: Dragging in a list where most rows do not exist
**As a user:** I want to drag a task anywhere in a list of thousands, by mouse, finger or keyboard, without stutter.
**Problem:** only about 30 of 5,000 rows are in the page. The dragged row scrolls out of view and is removed, in the middle of its drag.
**Options:** `@hello-pangea/dnd` (made for lists, with virtual lists, keyboard and screen reader messages; last release February
2025); `@dnd-kit/react` (active, but not at 1.0); or our own pointer code.
**Decision:** a trial of the first on 5,000 tasks, production build, on the laptop in headless Chromium. By mouse over 220 places
with automatic scrolling, and by keyboard over 59: no frame longer than 16.8 ms (the limit is 50), and at most 34 rows in the page.
It stays.
**Result:** two things the trial did not show. On a touch screen a task was picked up and then hung: the library drags a copy and
removes the row, the browser keeps sending the touches to the removed row, and the library listens on `window`, which they never
reach. We pass them on. And a task dropped after the last loaded row would vanish, because the store hides everything past its page
cursor. The cursor now moves along, since nothing can be between that row and the task. Both have a test.
**What I'd do at scale:** the library is quiet, so only the rows and the files around them know it. Changing it would not touch the store or the server.

## 2026-12-23: Undoing one failed change without losing the others
**As a user:** I tick off three tasks quickly. If the second cannot be saved, only that one should come back.
**Problem:** the obvious way is to remember the old state and put it back on a failure. That also throws away every change made
after it. Pages that arrive while something is being saved have the same trouble: they may be older than what is on the screen.
**Options:** store an undo step for each change (each needs its own, and they depend on the order); React's `useOptimistic` (drops its
changes when an action ends, so the server must send the whole list again each time); a data library such as TanStack Query (a
dependency, and its usual rollback is the old-state one); or keep the server's state and a queue of changes apart.
**Decision:** the last one. A change is a pure function that does nothing if it was already applied. The screen shows the server's state
with every waiting change applied to it. Saved: apply it to the server's state. Failed: drop it. Reads wait until nothing is being
saved and start again if something changed meanwhile, so an old answer never gets in.
**Result:** the e2e tests found what I had wrong. The plan relied on Next.js sending server actions one at a time. Its source shows
an exception: a navigation starts the next waiting action while the last still runs, and opening a task changes the address. So
completing a task could overtake adding its subtask, which then stayed open. The store now does the queueing, with a unit test
that failed before. A list of 5,000 tasks scrolls to its end with every task shown once and never more than 200 rows in the page.
**What I'd do at scale:** this queue is the first half of the sync in Phase 4: there it is kept in IndexedDB and survives a reload.

## 2026-12-22: Menus, dialogs and a drawer without a component library
**As a user:** I want to reach every action with the keyboard, on a phone or a laptop, and never lose my place.
**Problem:** a menu inside a scrolling sidebar gets cut off, a dialog must keep the focus inside, and a row that turns into a form
takes the focus with it when it goes. The menu, the dialog and the drawer also all listen for Escape.
**Options:** a headless library such as Radix (tested by many, but a dependency for three small parts); or the browser's own popover,
`<dialog>` and `inert`, which now do most of this.
**Decision:** the browser's own. The popover sits above everything and gives the focus back; the dialog keeps the focus inside;
`inert` on the rest of the page does that for the drawer. Our code adds arrow keys, the menu's position and where the focus goes
after a change. Each change runs in a React transition, so the new rows and the closed form appear together, and only then does the
focus move.
**Result:** one e2e test does every action with the keyboard only, at 360px dark and 1280px light, and checks the focus after each
step. Another found a real bug: renaming a folder that another tab had deleted removed the form, and the error message with it.
**What I'd do at scale:** move to a library once we need nested menus or comboboxes, where the edge cases multiply.

## 2026-12-22: Which list to lock, when the task itself can move
**As a user:** if I add a subtask in one tab while I move its task to another list in the other tab, both must work.
**Problem:** every change to an order locks the task's list first. But which list that is, I only know by reading the task, and
it can move between that read and the lock. Then the code holds the wrong lock. Locking the new list as well can deadlock with a
move in the other direction, which is why two lists are always locked in id order.
**Options:** one lock per user for all tasks (simple, but every change waits for every other); lock the task row first (then
two moves can hold a task each and wait for the other's list); or check again under the lock and start over if it moved.
**Decision:** check and start over, in a new transaction. It can only repeat if another move really happened in between.
**Result:** removing the lock makes four tests fail. Removing the retry made none fail, so I wrote the missing test: it holds
both lists' locks in two transactions and moves the task under the waiting call. 219 real moves into one gap wrote exactly the
keys that the package computes alone; after 1,000 the longest key has 169 characters. Adding 5,000 tasks at the top needs only
4. With 10,000 tasks, a page from the middle and a move's neighbour each take under 0.1 ms in the database, from their index.
**What I'd do at scale:** the same, since users never share a list yet. Shared lists (Phase 9) would make the lock busier.

## 2026-12-22: What to lock when lists change places
**As a user:** when I reorder my lists in two tabs, both changes should count and no list should vanish.
**Problem:** a new position key is computed from the neighbours' keys. Two writers that read at the same moment compute the
same key. Deleting a folder has a similar gap: a list can move in after the folder was emptied and before it is deleted.
**Options:** lock the Inbox row (every user has one, but moving tasks will lock list rows too, so the two could deadlock);
a unique index on the key, with a retry; or a Postgres advisory lock for each user, held until the transaction ends.
**Decision:** the advisory lock. It touches no row, so it cannot deadlock with task moves, and it ends with the transaction,
which Neon's pooler needs. All lists share one order across folders, so changing folder never needs a second key.
**Result:** I removed the lock to see if the tests would notice. Two of the three tests for this still passed, by lucky
timing. They now hold the lock in one transaction while another call waits, and fail every time the lock is missing.
**What I'd do at scale:** the same. The lock is per user, so users never wait for each other.

## 2026-12-22: Letting the database refuse another user's list
**As a user:** my tasks must never end up in someone else's list, or disappear because a list was deleted.
**Problem:** a plain foreign key only proves that the list exists, not whose it is. One forgotten check in a service would
store a link across users. And `on delete cascade` would silently delete tasks that a service forgot to move.
**Options:** check ownership in services only; Postgres row-level security (needs the user set on every pooled
connection); or put `user_id` in the foreign keys.
**Decision:** foreign keys on `(list_id, user_id)`, and no cascade from lists, columns, folders and parent tasks to what is in
them. The cost is one extra unique index on each referenced table.
**Result:** tests try each forbidden link in plain SQL and name the constraint that must refuse it. I expected the missing
cascade to block deleting a user; it does not, because Postgres checks such a key only after all the user's rows are gone.
Trying the migrations in a rolled-back transaction with 10,000 tasks showed that list, completed and trash pages read
straight from their index without sorting. That needed one correction: Drizzle writes `desc` indexes with `nulls last`, which
does not match a plain `order by ... desc`.
**What I'd do at scale:** the same keys, plus row-level security as a second barrier if other services wrote to the tables.

## 2026-12-22: From one HTTP request per query to a connection pool
**As a user:** when I delete a list, I want all of it to go or none of it, never half.
**Problem:** Neon's HTTP driver sends each query on its own, so code cannot read, decide and write in one transaction.
**Options:** Neon's WebSocket pool (already in the repo, and what ADR 0007 expected); plain `pg` with a pool (what Neon now
recommends on Vercel's Fluid compute, where one instance serves many requests); or HTTP for reads plus a pool for
transactions (two clients to test).
**Decision:** `pg`, after measuring instead of trusting either document (ADR 0009). The app derives Neon's pooled address
from the direct one, so no environment variable had to change and migrations keep a direct connection.
**Result:** on a preview, a warm query takes 1.1 to 1.6 ms (HTTP: 2.4 to 3.4 ms) and a four-step transaction 4.5 to 6.2 ms
(WebSocket: 8.6 to 13.6 ms). The price is 22 to 28 ms for a new connection. Reading Better Auth's source also corrected
our plan: its transaction covers the user and the account, but not the session. A test that makes saving the account fail
left a user row behind before the change, and leaves none now.
**What I'd do at scale:** watch the pooler's queue, and size the pool from measured load instead of a safe guess.

## 2026-12-22: One shared secret lets previews sign in, and it is the only real barrier
**As a user:** (as the developer) I want to try a change behind sign-in on its preview before it reaches production.
**Problem:** Google accepts only exact callback URLs, and every preview has a new hostname. Previews therefore sign in
through production's callback with Better Auth's `oAuthProxy`, and both sides must share a secret (ADR 0006). I expected
production's list of trusted preview hosts to limit who can use that callback. The library source says otherwise: the
callback accepts any state it can decrypt with the shared secret, and never looks at the host.
**Options:** no sign-in on previews (nothing shared, but previews show only signed-out pages); a fixed preview domain
registered with Google (needs a domain we do not own); or the shared secret, kept as narrow as possible.
**Decision:** the shared secret, separate from `BETTER_AUTH_SECRET`, so a leak does not expose sessions or stored tokens.
It does let an attacker assert any Google identity, so only the owner's branches get previews and forks never do. A
preview accepts only its own two hosts. Production's own sign-ins are pinned to the direct flow with `currentURL`,
because a proxied sign-in skips the check that the browser finishing it is the one that started it.
**Result:** `oauth-proxy.integration.test.ts` runs both deployments in one process, with only Google faked. Production
gets a database that cannot be reached, so a passing sign-in proves it writes nothing. It also covers cancelling, an old
or reused hand-over, foreign hosts and a wrong secret. One test records that a foreign host holding the secret is served.
The first real preview sign-in has to wait for the merge, because production must run the plugin first.
**What I'd do at scale:** a separate Google client and a stable staging domain for previews, so production shares
nothing with them.

## 2026-12-22: Pre-selecting the browser time zone without a hydration mismatch
**As a user:** when I open settings before any time zone is saved, the picker should already show my browser's
zone, so changing only the week start does not save `UTC` by mistake.
**Problem:** the server rendering the settings page cannot know the browser's IANA zone, while the browser can.
Reading `Intl` during the first client render would make the markup differ from the server's HTML; setting state
from an effect adds another render and fights the hooks lint rule.
**Options:** render the browser zone only after an effect (works, but an extra render and state in an effect);
keep the select controlled by a derived value read through `useSyncExternalStore` (server snapshot `null`, client
snapshot the browser zone) so the server HTML stays `UTC` until hydration and then updates with no effect; or
leave `UTC` selected and rely on the layout's hidden detector (saving only the week start still stores `UTC`).
**Decision:** `useSyncExternalStore` with a `null` server snapshot. The form keeps the user's explicit pick in
state; until they pick, a derived value follows the browser zone when nothing is stored. The helper text shows
"Defaulting to UTC…" only while no zone is stored and no valid browser zone is known. The hidden detector still
uses the conditional upsert, so two tabs or a save racing detection keep one value.
**Result:** Playwright with a fixed browser time zone verifies the pre-selected value, the "Use browser time
zone" shortcut and saving; integration tests verify the conditional upsert against two tabs and the
tenant-isolation helper covers all three service exports.
**What I'd do at scale:** serve the supported-zone list from a cached endpoint or static asset instead of
rebuilding it per request, and consider geo/IP hints only as a fallback for clients that cannot report a zone.

## 2026-12-22: The tenant-isolation check looks for leaked data, not for an empty result
**As a user:** I never want to see someone else's tasks or settings, even through a bug in one query.
**Problem:** AGENTS.md says every query is scoped by `userId` and that a test helper checks it. The obvious
check, "user B gets nothing back", does not fit every function. `getSettings` for a user with no row returns
that user's defaults: correct, but not empty. A write such as "rename this time zone" returns nothing whether
or not it touched another user's row.
**Options:** a per-case assertion written by each test (flexible, but a careless case passes anything); "null
or not found" only (wrong for defaults and for writes); or a fixed rule every case must meet.
**Decision:** a fixed rule in `checkIsolation` (`src/test/tenancy.ts`). User A's seed returns markers, values
unique to A's data. B's result, serialised, must contain neither A's id nor a marker, which catches unscoped
reads. A snapshot of A's rows, read straight from the database, must be the same before and after B's call,
which catches unscoped writes and deletes. Markers must appear in A's snapshot, so a case cannot check
nothing. `describeIsolation` adds a failing test for every exported function with no case, so a new export
cannot skip the check. The case type has the same rule, so a missing case is also a type error.
**Result:** `tenancy.integration.test.ts` runs sample functions on `user_settings`. The scoped read and write
pass. The same read and write without the `userId` filter both fail, each with its own message.
**What I'd do at scale:** keep the helper and add Postgres row-level security as a second layer, so a missed
filter fails in the database too (an open question in ARCHITECTURE.md).

## 2026-12-19: Google id tokens are not stored, because Better Auth would keep them in plaintext
**As a user:** I want a leaked database backup to give an attacker nothing they can use against my Google
account.
**Problem:** spec 002 requires Google tokens to be encrypted at rest, so `account.encryptOAuthTokens` is on.
An integration test that reads the raw `accounts` row showed that Better Auth 1.7.30 encrypts only the access
and refresh tokens. The id token (a signed JWT with the user's email, name and Google id) was stored as
plaintext. The library source confirms it: `setTokenUtil` is only ever applied to `accessToken` and
`refreshToken`.
**Options:** encrypt the id token ourselves in a database hook (more code, and our own crypto beside the
library's); accept it (it expires after an hour, but still leaks identity data and breaks the spec); or not
store it at all.
**Decision:** not store it. Daybook never reads the id token after sign-in: identity is already in `users`, and
refreshing access uses the refresh token. The `account` create and update hooks in `createAuth()` set `idToken`
to null. Data you don't keep can't leak.
**Result:** `auth.integration.test.ts` signs in twice through Better Auth's own Google id-token flow, with
Google's side stubbed, and checks that `id_token` is null and that `access_token` differs from the original
and decrypts back to it with `BETTER_AUTH_SECRET`.
**What I'd do at scale:** the same. Add key rotation for the token encryption key (Better Auth supports
versioned secrets) and a test that fails if a new token column appears unencrypted.

## 2026-12-19: Sign-in variables checked apart from the rest, auth instance built lazily
**As a user:** none directly; it keeps deploys and CI working while sign-in is added.
**Problem:** `parseEnv()` runs in drizzle-kit, the health check and the database tests. If it also required
`GOOGLE_CLIENT_SECRET` and `BETTER_AUTH_SECRET`, every one of those would need OAuth secrets. That includes
CI's integration job, which has no reason to hold them.
**Options:** one schema with everything optional (a missing secret is found only at the first sign-in, with a
vague error); one schema with everything required (spreads secrets to tools that don't need them); or a
separate `parseAuthEnv()` used only by the auth instance.
**Decision:** a separate `parseAuthEnv()`/`getAuthEnv()` with the per-environment rule (`BETTER_AUTH_URL`
required except on Vercel previews, where T8 derives it from the host). The app's auth instance is built
on first use by `getAuth()`, the same pattern as `getDb()`.
**Result:** unit tests cover each rule. `next build` succeeds with every sign-in variable blank.
**What I'd do at scale:** the same split. Add a startup health check that calls `getAuthEnv()`, so a bad
deploy fails its smoke test, not a user's first sign-in.

## 2026-12-19: Time-ordered UUIDv7 ids
**As a user:** I want new tasks and sessions to be listed in the order they were created, and the app to stay
fast as tables grow.
**Problem:** Postgres keeps the primary key index as a B-tree that points to rows stored in an unordered heap. Sequential integer ids or random UUIDv4
sit at opposite ends: integers are server-only and reveal row counts, while random UUIDs scatter every insert
across the index (page splits, cache misses) and need an extra `created_at` column to sort by. Clients also need
to create ids offline in Phase 4 (multi-repo roadmap: desktop, Android, iOS), so an id must be generatable
without the database.
**Options:** `bigserial`/identity (compact, ordered, but server-generated and guessable); UUIDv4 (standard,
offline, 122 random bits, but unordered at the index level); ULID or KSUID (ordered, but not a standard and
needs a dependency or custom code anyway); UUIDv7 from RFC 9562 (48-bit Unix ms timestamp first, then version,
counter and random bits, so it is a standard UUID column that sorts by creation time).
**Decision:** a small custom UUIDv7 generator in `src/lib/ids/uuidv7.ts` using only
`globalThis.crypto.getRandomValues` (no Node imports, so the Phase 4 browser/mobile clients reuse the same
rules). The timestamp takes the top 48 bits; a 12-bit counter sits in `rand_a`, seeded with 11 random bits (its top bit clear), which
leaves room for at least 2,048 more ids in one millisecond before a counter overflow pushes the stored
timestamp on by 1 ms and reseeds; a clock that goes backwards keeps the stored timestamp instead of going
backwards; `rand_b` holds 62 random bits. Ids are lowercase and hyphenated, and text order equals byte order
(and Postgres `uuid` order). No new dependency.
**Result:** unit tests with an injected clock and random source cover format, version and variant bits, the
embedded timestamp, a random seed with its top bit clear, 10,000 ids in one millisecond strictly increasing,
counter overflow moving the timestamp on by 1 ms and reseeding, the clock going backwards, and text order
matching byte order.
**What I'd do at scale:** keep the generator monotonic per process only, which is enough for one server; if
many clients generate ids that must be globally ordered, compare timestamps and accept that same-millisecond
ordering between devices is not guaranteed. UUIDv7 still gives index locality per insert time, which is the
property that matters for B-tree health.

## 2026-12-18: Browser errors that a blocker hid
**As a user:** I want crashes in my browser reported, not only crashes on the server.
**Problem:** in the production error test the server error reached Better Stack but the browser error did not.
The SDK client was set up correctly (enabled, DSN, environment `production`), and a manual `captureException`
built an envelope, but its POST to `*.betterstackdata.com/.../envelope/` failed with `net::ERR_BLOCKED_BY_CLIENT`:
a content blocker in the Chrome profile used for the test stopped it. Nothing was wrong with the code.
**Options:** apply the ADR 0004 fallback (send browser errors to Sentry); change the test browser's profile;
re-test in a clean browser; add a same-origin `tunnel` route so blockers cannot tell the requests apart.
**Decision:** re-test in the repo's Playwright Chromium (no extensions). The ADR 0004 fallback would not have
helped: blockers block `sentry.io` too, so it is kept for a real Better Stack failure. The `tunnel` route is
deferred to Phase 10 in `docs/PLAN.md`: it costs a function invocation per event and is not needed to prove
the setup. I first also blamed `window.onerror` being `null`; the clean-browser run showed the SDK reports
uncaught errors without it, so that sign was wrong. Lesson: rule out the test browser before blaming the code.
**Result:** in Playwright Chromium an uncaught error thrown from a `setTimeout` on `/` produced an envelope POST
answered 200, and "Daybook test error from the browser" appeared in Better Stack (environment production).
**What I'd do at scale:** the `tunnel` route (with a size limit and DSN check, so it is not an open relay), and
a synthetic browser check that throws a test error on a schedule and alerts when it does not arrive.

## 2026-12-18: Error tracking on Better Stack, and a deploy that served 404 for everything
**As a user:** I want to hear about a crash in production before I notice it myself, and to know within minutes
when the app is down.
**Problem:** three parts. (1) Better Stack accepts the Sentry protocol, but `withSentryConfig` (source-map upload,
tunnel route) targets Sentry's own servers. (2) Proving that reporting works needs an endpoint that throws on
purpose, and such an endpoint must not be reachable the rest of the time. (3) The first production deploy
answered Vercel's own `404 NOT_FOUND` (`X-Vercel-Error`) for every path, `/api/health` included.
**Options:** for (2), a page-level `notFound()` alone vs a gate in `src/proxy.ts`; a build-time flag vs one read
per request. For (3), redeploying vs reading the project settings.
**Decision:** (1) the plain SDK, `@sentry/nextjs` pinned, server init in `instrumentation.ts` after env
validation plus `onRequestError`, browser init in `instrumentation-client.ts`, `global-error.tsx`; errors only,
`sendDefaultPii: false`, disabled without a DSN; no `withSentryConfig`. (2) A server-only flag
`ERROR_TEST_ENABLED`, read per request, checked in the proxy (404 before rendering) and again in the route and
the page. The proxy is needed because with Cache Components the static shell streams first, so a page-level
`notFound()` answers 200; the e2e test caught that. The route is POST-only so crawlers cannot trigger it.
(3) The cause was the Vercel Framework Preset: "Other", because the project was created (T0) before the
Next.js app existed, so Vercel served the build output as static files. Set to Next.js and redeployed. The
same check found Vercel's Node.js Version on 26.x while `.nvmrc` and CI use 24; set to 24.x.
**Result:** production `/api/health` returns 200 `{"status":"ok","db":"ok"}`; a Better Stack monitor checks it
every 3 minutes (up on the first check). Server and browser test errors both arrived in Better Stack from
production (see "Browser errors that a blocker hid").
**What I'd do at scale:** keep source maps private but upload them so stack traces are readable; sample
performance traces; put project settings (framework, Node version, env names) in `vercel.json` or IaC so a
dashboard default cannot drift from the repo.

## 2026-12-18: CI without pull requests
**As a user:** I want every pushed branch checked automatically, so broken code is caught before it reaches `main`.
**Problem:** this repo merges branches straight into `main` with no pull requests, so the usual "required checks
on a PR" gate does not exist. CI also needs a database for integration and e2e tests without ever touching
`dev` or production.
**Options:** run e2e against `pnpm dev` (fast, but not what ships) vs a production build; a Neon branch per CI
run (isolated, but needs a Neon API key in CI) vs the existing `test` branch; actions pinned by tag vs by
commit SHA.
**Decision:** two jobs on every push: `check` (lint, typecheck, Vitest with `TEST_DATABASE_URL`) and `e2e`
(Playwright against `pnpm build && pnpm start`, with `DATABASE_URL` set to the `test` branch, which also lets
e2e call `/api/health` against a real database). Actions pinned to full commit SHAs (a moved tag cannot change
what runs), read-only token, `persist-credentials: false`, secrets only on the steps that need them.
No required status checks on `main`: the merge commit is created locally, so a required check could never have
passed on it before the push; instead the merging agent runs the checks on the merged result (review rule 6),
and CI runs again on `main` after the push.
**Result:** the first run was green (both jobs under a minute); a throwaway branch with `expect(1).toBe(2)`
turned the `check` job red, then the branch was deleted.
**What I'd do at scale:** pull requests with required checks and a merge queue, so `main` only ever receives
commits CI has already passed; a Neon branch per CI run so concurrent runs cannot race on one shared test
database.

## 2026-12-18: A health check that never hangs and is never cached
**As a user:** I want an uptime monitor to tell me within seconds when the app or its database is down.
**Problem:** Neon suspends idle computes, so the first query after a pause is slow, and a database that is down
can leave a request hanging until the platform kills it. Separately, with Next 16's Cache Components a `GET`
route handler can be prerendered at build time, which would freeze "ok" into a static file.
**Options:** abort the query through the driver's fetch options (driver-specific) vs racing the ping against a
timer (works with any driver; the slow query still finishes in the background); `export const dynamic`
(not allowed with Cache Components) vs `await connection()`.
**Decision:** `select 1` raced against a 3 s timer; any throw, rejection or timeout reports `503
{"status":"error","db":"unreachable"}`. The log line carries only the error message, never the error object.
`connection()` keeps the route per request, and `Cache-Control: no-store` stops any cache in between.
**Result:** `next build` lists `/api/health` as dynamic (ƒ). Against `next start`: 200 with the `dev` database,
and 503 in 3.08 s with an unreachable host. Unit tests cover throw, reject and timeout; integration tests call
the route against the Neon `test` branch and an unreachable host.
**What I'd do at scale:** split liveness (process up, no db) from readiness (dependencies up) so a database
blip does not make a load balancer kill healthy instances, and cache the db result for a few seconds so many
monitors do not each cost a query.

## 2026-12-18: Connecting Drizzle to Neon (driver, URL, version)
**As a user:** I want the app to reach its database reliably on Vercel without paying for a connection pooler.
**Problem:** Neon offers a direct and a pooled connection string, and several drivers (HTTP, WebSocket, TCP).
Drizzle's docs now default to the 1.0 release candidate, while npm's `latest` is 0.45.4.
**Options:** pooled URL + TCP driver (classic, but serverless functions open many connections); HTTP driver
(one HTTPS request per query, nothing to pool, no interactive transactions); 1.0 RC vs stable 0.45.
**Decision:** the Neon HTTP driver with the one direct URL already in Vercel: HTTP needs no pooler, so a
second (pooled) variable adds nothing yet. Pinned stable `drizzle-orm@0.45.4` and `drizzle-kit@0.31.11`
(ADR 0002 says pin; an RC can still break). Integration tests use the Neon `test` branch, never `dev`.
**Result:** the first migration creates `app_meta`; integration tests write, overwrite and read it.
**What I'd do at scale:** move transactional paths (sync push, outbox) to the WebSocket driver as planned.
`pnpm db:migrate` (drizzle-kit) already migrates over Neon's WebSocket pool inside a transaction; only the
test setup uses the HTTP migrator, which has no transaction, which is acceptable for a disposable test branch.
Upgrade to Drizzle 1.0 as its own chore once it is stable.

## 2026-12-18: Pinning Node 24 instead of the Active LTS 26
**As a user:** I want `pnpm dev` and deploy previews to behave the same on my machine, in CI and on Vercel.
**Problem:** Node 26 (Lithium) became Active LTS in October 2026, so the "current LTS" is 26, but this
machine has Node 24 and Vercel builds on Node 24.x.
**Options:** pin 26 and upgrade the local machine and Vercel (blocked until Vercel supports it); pin 24
(Maintenance LTS, still supported until April 2028) so every environment matches.
**Decision:** pin 24 in `.nvmrc`; upgrade to 26 later as a separate chore once Vercel supports it. Tech lead
call recorded in the T1 handoff.
**Result:** `pnpm lint` passes and `pnpm dev` serves the default page on Node v24.24.0 with pnpm 11.13.0.
**What I'd do at scale:** pin the Node major in one place (`.nvmrc` plus `engines`/CI) and bump it with a
scheduled chore, so runtime upgrades do not ride along with feature work.

## 2026-12-17: Why a modular monolith
**Problem:** a task app with sync, reminders, an API and integrations could be split into many services.
**Options:** microservices from day one vs one deployable app with strict module boundaries.
**Decision:** modular monolith (ADR 0001). One person, one database, free-tier hosting; microservices would add
network failures, deploy coordination and cost with no benefit at this scale.
**What I'd do at scale:** extract the reminder dispatcher and sync service first, since they have different
scaling and reliability needs from the UI.
