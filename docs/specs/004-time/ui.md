# 004: Time — UI design

- **Status:** Part A reviewed by Claude Code and approved by human, 2026-12-24; Parts B–D to follow
- **Spec:** [spec.md](./spec.md)
- **Plan:** [plan.md](./plan.md)
- **Author:** Gemini Neon
- **Structure:**
  - **Part A** (sections 1–5, needed before T3): routes & rollout, tokens, date formatting & midnight clock, dates on rows/cards/search/detail, the date picker, and typed dates in "Add a task" (T3, T6).
  - **Part B** *(to be added before T4)*: calendar frame, agenda, month, day (T4, T5).
  - **Part C** *(to be added before T10)*: repeat picker, skip, "Only this one" / "This and all later ones", delete choices, undo (T10, T11).
  - **Part D** *(to be added before T12)*: week, three days, calendar dragging, timeline (T12–T14).

---

# Part A — Dates on tasks, Date Picker, and Typed Dates (T3, T6)

## 1. Routes & progressive rollout

All routes from [plan.md](./plan.md) are confirmed:

| Route | Purpose | Ships in |
|---|---|---|
| `/app`, `/app/lists/[listId]`, `/app/tags/[tagId]`, `/app/search` | Existing views enhanced with due dates, overdue labels, `"Change date…"` menu action, date picker in Task Detail, and typed-date detection in Quick Add | T3 (dates + picker), T6 (typed dates), T10–T11 (repeats) |
| `/app/calendar` | Calendar views (`?view=agenda\|month\|week\|three-days\|day\|timeline&date=YYYY-MM-DD`, defaults to `agenda` and today in the user's zone; `?task=<id>` opens Task Detail) | T4 (frame + agenda), T5 (month + day), T12 (week + three days), T13 (drag), T14 (timeline) |

**Page `<title>` metadata:** `/app/calendar` → `Calendar — Daybook`.

**No dead links or premature controls:** every merge deploys to production.
- **T3** adds due dates on rows/cards/search, `"Change date…"` in task menus, and the Date Picker in Task Detail. No Calendar sidebar link, no typed-date detection, and no Repeat control yet.
- **T4** adds the `Calendar` link in the sidebar Primary nav (below `Inbox`, above `Search`).
- **T6** adds live typed-date detection in Quick Add and phrase parsing in the Date Picker's text input.
- **T10–T11** add the Repeat picker, Skip, occurrence dialogs, and `"every ..."` phrases.

---

## 2. Design tokens (additions to `003-core-tasks/ui.md`)

Reuse all existing semantic tokens from `src/app/globals.css` (`--surface-*`, `--ink-*`, `--border-*`, `--accent-primary`, `--danger-*`, `--priority-low-*`, `--toast-*`). Add one semantic pair for `"Today"` dates (meeting WCAG AA ≥ 4.5:1 on `--surface-card` and `--surface-active`):

| Token | Light (`:root`) | Dark (`prefers-color-scheme: dark`) | Usage |
|---|---|---|---|
| `--date-today-ink` | `#1d4ed8` (`blue-700`, 6.7:1 on `#fff`) | `#93c5fd` (`blue-300`, 9.8:1 on `#18181b`) | `"Today"` due-date label (always paired with text, never colour alone) |

Reuse existing tokens for other date states:
- **Overdue (open tasks only):** `--danger-ink` on `--danger-bg` pill (always paired with the word `"Overdue"`, never colour alone).
- **Upcoming / future / completed dates:** `--ink-secondary` (plain text or subtle borderless chip).
- **Recognized typed-date chip (T6):** `--priority-low-ink` on `--priority-low-bg` (≥ 6.2:1 in both modes).

---

## 3. Date formatting, overdue rules, and midnight clock (T3)

All date display and comparisons use the **user's IANA time zone** (`userSettings.timeZone`) and `weekStart` from settings — never the browser's or server's local time zone.

### Server/client hydration & midnight rollover
- The server passes the initial `now` (UTC instant) and `timeZone` into the `/app` shell so server HTML and first client render agree on `"Today"`, `"Tomorrow"`, `"Yesterday"`, and `"Overdue"`.
- A lightweight client clock provider schedules a single timer to `nextMidnight(now, timeZone)` (using `src/lib/dates/zoned.ts`) and updates `today` when it fires.
- On `document` `visibilitychange` (when the tab becomes visible again), recompute `now` immediately and re-arm the timer so a laptop waking from sleep updates `"Today"` and `"Overdue"` right away without a reload.

### Display format
- **Relative day labels:** `"Today"`, `"Tomorrow"`, or `"Yesterday"` when the task's due calendar date (in `userSettings.timeZone`) matches `today`, `today + 1`, or `today - 1`.
- **Other dates:** formatted in the browser's locale (`Intl.DateTimeFormat` with `timeZone` set to `userSettings.timeZone` for timed dates, and `timeZone: "UTC"` on noon UTC for all-day `YYYY-MM-DD` dates so it never shifts):
  - Same calendar year as `today`: short month + day (e.g. `5 Mar` or `Mar 5`).
  - Different year: includes 4-digit year (e.g. `5 Mar 2028`).
- **Timed tasks:** append localized hour and minute (e.g. `Today, 17:00`, `Tomorrow, 09:30`, `5 Mar, 14:00`).
- **Overdue rule (open tasks only):**
  - All-day task: `dueDate < today`.
  - Timed task: `dueAt < now` (re-checked when `now` advances or the tab regains focus; a lightweight 60 s interval while the tab is visible keeps same-day timed tasks accurate).
  - **Words, not colour alone:** prefix visibly with `"Overdue · "` (e.g. `Overdue · Yesterday`, `Overdue · Today, 09:00`, `Overdue · 5 Mar`), styled in `--danger-ink` on `--danger-bg` (`rounded-full px-2 py-0.5 text-xs font-medium`).
- **Completed tasks:** never marked overdue; rendered in neutral `--ink-secondary` (e.g. `Yesterday`, `5 Mar, 14:00`).
- **Subtasks:** never show dates (subtasks have no dates of their own).

---

## 4. Dates on rows, board cards, search results, and Task Detail (T3)

### List view, Tag page, and Search results
```
Desktop list row:
┌──────────────────────────────────────────────────────────────────────────┐
│ [::] [ ]  Send Q1 report          [Overdue · Yesterday] [High] [#work] … │
└──────────────────────────────────────────────────────────────────────────┘

360px list row:
┌─────────────────────────────────────────┐
│ [::] [ ]  Send Q1 report    [High]  […] │
│           Overdue · Yesterday           │
└─────────────────────────────────────────┘
```
- **Placement from `640px`:** in `TaskRowContent`, render a compact `shrink-0` due-date badge alongside the existing subtask progress, priority, and tag pills.
- **Placement below `640px`:** the badge is on a second line under the title. Beside the title, there are only about 120px for all badges, and `"Overdue · Today, 09:00"` alone needs about 140px. Undated tasks keep one line.
- **Screen readers:** the badge starts with a hidden `"Due: "` (`sr-only`), like the priority pill, on rows, cards, and results: `"Due: Tomorrow, 17:00"`, `"Due: Overdue · Yesterday"`.
- **Row heights stay as they are** (`48px` in lists, `64px` in search), so virtualisation geometry does not change: a title of `20px` and a date of at most `20px` fit in both. In search results below `640px`, the date comes first on the existing second line, and the context after it truncates. Tag/list pills continue shrinking first (`shrink-[4]`), and the title truncates cleanly with `min-w-16`.
- **Board cards (`BoardCardContent`):** the bottom area (`col-start-2 row-start-2`, `44px` high and about `176px` wide) gets two lines: the due-date badge on its own line, and the subtask progress, priority, and tag pills below it. Side by side, an overdue date with a time and `"High"` would be cut off. Card height remains fixed (`CARD = 96px`, `SLOT = 104px`). Undated cards look as before.
- **Start date on rows/cards:** not shown on compact rows/cards (due date only, to avoid crowding); shown in Task Detail and in calendar views (Part B/D).
- **Task `…` menu (rows, board cards, search results):** add `"Change date…"` for top-level tasks (hidden on subtasks), placed above `"Move to list…"`. Opens the Date Picker dialog; closing or saving returns focus to the `…` trigger button.

### Task Detail (`TaskFields`)
Placed in `TaskFields` for non-subtask tasks only (hidden on subtasks), directly below the title and above `Priority`:

```
┌──────────────────────────────────────────────┐
│ Due     [ Tomorrow, 17:00            ]  [×]  │
│         Starts: 3 Mar, 09:00                 │
└──────────────────────────────────────────────┘
```

- **Row label:** `"Due"` (same width/alignment as `Priority`, `List`, `Column`, `Tags`).
- **Trigger button:** `<button type="button" aria-haspopup="dialog">` (`h-11 lg:h-10`, full remaining width, `text-left`, border `--border-control`). Its accessible name includes the label: `"Due, Tomorrow, 17:00"`, or `"Due, Add due date"`.
  - Undated: `"Add due date"` in `--ink-muted`.
  - Dated: formatted due date (`"Tomorrow, 17:00"`, `"Overdue · Yesterday"`, etc.), with subtle calendar icon (`aria-hidden="true"`).
  - If a start date is also set, display a compact line directly below the button, which describes it (`aria-describedby`): `"Starts: <formatted start>"` in `text-xs text-ink-secondary`.
- **Remove button:** visible when the task has a due date: `<button type="button" aria-label="Remove due date">` (`×`, `h-11 w-11 lg:h-10 lg:w-10`).
  - Clicking removes due date (and start date, plus repeat in T10) optimistically, moves focus to the `"Add due date"` trigger button, and shows the floating **Undo** toast (`role="status"`, 8 s):
    - Copy: `"Removed due date."` (or `"Removed dates."` if a start date was also set) + `"Undo"` button.
    - Clicking `"Undo"` calls `undoDates(taskId, changeId)`. If the server returns `out_of_date`, show a `role="alert"` message in the task's error area: `"Could not undo: the task changed since."`.

---

## 5. Date Picker dialog (T3; phrase input enhanced in T6)

Opened from the Task Detail `"Due"` button or any task's `"Change date…"` menu item. Uses the existing modal `Dialog` pattern (`role="dialog" aria-modal="true" aria-label="Choose date"`) so it traps focus, closes cleanly on `Escape`, never clips inside virtualised scroll containers, and fits `360px` with zero horizontal overflow (`w-[min(calc(100vw-2rem),22rem)]`). A click on the backdrop does not close it, as in the other dialogs, so typed text is not lost. On low screens the dialog itself scrolls.

**Focus on opening:** the selected day in the grid, or today without a due date.

**Element ids** in this document are examples. Real ones are generated (`useId`), because two pages with a task can be in the document at once.

```
┌────────────────────────────────────────┐
│ Choose date                        [×] │
├────────────────────────────────────────┤
│ Due date                               │
│ [ 2027-03-05                         ] │
│ [ Today ]  [ Tomorrow ]  [ Next week ] │
│                                        │
│  [<]         March 2027           [>]  │
│  Mo  Tu  We  Th  Fr  Sa  Su            │
│   1   2   3   4  [5]  6   7            │
│   8   9  10  11  12  13  14            │
│  15  16  17  18  19  20  21            │
│  22  23  24  25  26  27  28            │
│  29  30  31                            │
│                                        │
│ + Add time  (or Time: [17:00] [×])     │
│ + Add start (or Start: [2027-03-03][×])│
├────────────────────────────────────────┤
│ [Remove]             [Cancel]  [Save]  │
└────────────────────────────────────────┘
```

### Controls & behaviour
1. **Due date text input:**
   - `<label htmlFor="due-date-input">Due date</label>`, `<input id="due-date-input" type="text" />` (no `maxLength`).
   - **T3:** accepts `YYYY-MM-DD`; placeholder `"YYYY-MM-DD"`. Typing a valid date moves the calendar grid highlight to that month/day.
   - **T6:** also runs `readDates(text, context)` from `src/modules/tasks/domain/phrases/`; placeholder `"e.g. tomorrow 5pm or 2027-03-05"`. When a phrase is recognized, shows a live preview line beneath the input (e.g. `"Thu 4 March 2027, 17:00"`) and updates the grid (and time field if timed).
2. **Quick preset buttons:** `Today`, `Tomorrow`, `Next week` (first day of next week per `userSettings.weekStart`). Clicking updates the draft due date (preserving any already-entered time), the text input, and the grid. The focus stays on the button.
3. **Month calendar grid (W3C APG Date Picker pattern):**
   - Header: `<button type="button" aria-label="Previous month">`, `<h2 id="picker-month" aria-live="polite">March 2027</h2>`, `<button type="button" aria-label="Next month">`.
   - The grid ends at January 1970 and December 2099: there, the button for the previous or next month has `aria-disabled="true"`, and the keys stop at the last possible day.
   - `<table role="grid" aria-labelledby="picker-month">` with 7 columns starting on `userSettings.weekStart` (`Su`, `Mo`, or `Sa`; `<th abbr="Monday">Mo</th>`).
   - **Single Tab stop (roving `tabIndex`):** only the active/focused day cell has `tabIndex={0}`; all other day buttons have `tabIndex={-1}`.
   - **Keyboard navigation inside the grid:**
     - `ArrowLeft` / `ArrowRight`: −1 / +1 day (crosses month boundaries automatically).
     - `ArrowUp` / `ArrowDown`: −7 / +7 days.
     - `Home` / `End`: first / last day of the current week row.
     - `PageUp` / `PageDown`: same day in previous / next month (clamped to month end, e.g. 31 Mar → 28 Feb).
     - `Shift + PageUp` / `Shift + PageDown`: same day in previous / next year.
     - `Enter` / `Space`: selects the focused day as the draft due date.
   - **Day button attributes:**
     - `aria-label` with full spoken date (e.g. `"Friday, 5 March 2027"`).
     - `aria-current="date"` on today (in `userSettings.timeZone`), visually marked with a subtle ring/dot.
     - `aria-pressed="true"` on the currently selected draft due date, styled with `--accent-primary` / `--accent-primary-ink`.
     - Minimum `40×40px` (`h-10 w-10`) hit target on desktop and `40×40px` (fitting 7 columns cleanly inside `328px` modal width at `360px` viewport!).
4. **Optional Due Time:**
   - Collapsed by default when all-day: `<button type="button">+ Add time</button>`.
   - Expanded: `<label htmlFor="due-time-input">Time</label>`, `<input id="due-time-input" type="text" inputMode="numeric" placeholder="HH:MM" />` (24-hour `HH:MM`, matching `isValidTime`) + `<button type="button" aria-label="Remove time">×</button>`.
   - **DST skipped-time preview (spec requirement):** Whenever the draft due date + time (or start date + time) falls in a DST gap (`localToInstant(...).moved === true`), display an inline `role="status"` note **before saving**:
     - `"Clocks skip <entered> on this day in <timeZone>. It will be saved as <shifted>."`
     - Example: `"Clocks skip 02:30 on this day in Europe/Budapest. It will be saved as 03:30."`
5. **Optional Start Date / Time:**
   - Collapsed by default when unset: `<button type="button">+ Add start</button>` (`aria-disabled="true"` until there is a due date).
   - Expanded:
     - All-day mode: `Start date` (`YYYY-MM-DD`) + `"Remove start"` (`×`).
     - Timed mode: `Start date` (`YYYY-MM-DD`) + `Start time` (`HH:MM`) + `"Remove start"` (`×`).
   - Switching between all-day and timed keeps both aligned: adding a due time when a start date exists shows the start time field (defaulting to the due time if same day, or `09:00` if earlier day); removing due time removes start time too.
6. **Validation & error states (inline `role="alert"`, keeping user's typed text):**
   - Impossible date or year outside 1970–2099: `"Enter a valid date between 1970 and 2099."`
   - Invalid time: `"Enter a valid time as HH:MM."`
   - Start after due: `"Start must be on or before the due date."`
   - Unexpected save failure: roll back optimistic date update and show `role="alert"` `"Could not save date. Please try again."` (`"That task no longer exists."` on `not_found`).
7. **Footer buttons:**
   - Left: `"Remove"` (shown only when editing a task that already has a date; removes dates with Undo toast and closes dialog).
   - Right: `"Cancel"` (secondary) and `"Save"` (primary; uses `aria-disabled="true"` + `aria-busy="true"` while saving).
   - `Escape` closes without saving and restores focus to the trigger.

---

## 6. Typed dates in "Add a task" (`QuickAdd`, T6)

Applies to the `"Add a task"` input in list view, board columns, and (later) calendar quick-add. Never runs when editing an existing task's title.

```
List quick-add with recognized phrase:
┌──────────────────────────────────────────────────────────────────────┐
│ [ Send report tomorrow 5pm                                ]  [ Add ] │
│   [ 📅 “tomorrow 5pm” → Thu 4 Mar 2027, 17:00   × ]                  │
└──────────────────────────────────────────────────────────────────────┘
```

### Interaction & accessibility
- **Standard `<input>` kept intact:** Do not replace `<input>` with `contenteditable`. The user types normally; `findPhrase(text, { now, timeZone, weekStart })` runs locally on input.
- **Preview chip (shown directly beneath the input whenever `findPhrase` returns a match that has not been dismissed):**
  - Styled with `--priority-low-bg` and `--priority-low-ink`, wrapping cleanly at `360px` with zero horizontal overflow.
  - Shows the matched phrase text and the full resolved date/time: `“<phrase>” → <full date>` (e.g. `“tomorrow 5pm” → Thu 4 March 2027, 17:00`, or `“tomorrow” → Thu 4 March 2027`).
  - Contains a dismiss button: `<button type="button" aria-label="Keep “<phrase>” as text">` (`×`, `min-h-9 min-w-9` / `h-11` on mobile), reachable by mouse/touch, and as the next `Tab` stop after the input, before `"Add"`.
- **Screen-reader announcement (debounced once when typing pauses):**
  - A mounted `role="status"` live region (`sr-only`) announces ~400 ms after typing stops (and only when the resolved date changes):
    - `"Date detected: <full date>. To keep it as text, press Tab, then Enter."`
- **Dismissing before saving:**
  - Activating `×` stores the dismissed phrase substring for this input session so those exact words are not re-detected while the user finishes typing; hides the chip; announces `"Kept as text."`; returns focus to the `"Add a task"` input.
  - Submitting or clearing the input resets the dismissed list.
- **Pressing Enter / clicking Add:**
  - Saves the task with the stripped `title` (`"Send report"`) and the detected `TaskDates` in one `createTask` call, clears the input, and keeps focus in the input.
  - **If only the phrase was typed** (e.g. `"tomorrow"`): `findPhrase` returns `null`, so no chip appears and Enter saves `"tomorrow"` as a plain undated task.
- **Post-save `"Keep as text"` toast:**
  - Immediately after adding a task that had a parsed date phrase, show the floating toast (`role="status"`, 8 s):
    - Copy: `"Due <short date>."` (e.g. `"Due Thu 4 Mar, 17:00."`) + `"Keep as text"` button.
    - Clicking `"Keep as text"` restores the exact original typed string as the task title and removes the date. If the task was deleted or changed since, show `role="alert"` `"Could not keep as text. Please edit the task."`.

---

## 7. Copy reference (Part A)

| Element | Copy |
|---|---|
| Undated detail button | `Add due date` |
| Task menu action | `Change date…` |
| Date picker title | `Choose date` |
| Quick presets | `Today`, `Tomorrow`, `Next week` |
| Optional toggles | `+ Add time`, `+ Add start` |
| Overdue prefix | `Overdue · <date>` |
| DST gap warning | `Clocks skip <entered> on this day in <timeZone>. It will be saved as <shifted>.` |
| Invalid date error | `Enter a valid date between 1970 and 2099.` |
| Invalid time error | `Enter a valid time as HH:MM.` |
| Start after due error | `Start must be on or before the due date.` |
| Save date error | `Could not save date. Please try again.` |
| Remove date toast | `Removed due date.` / `Removed dates.` + `Undo` |
| Stale undo error | `Could not undo: the task changed since.` |
| Typed-date SR announcement | `Date detected: <full date>. To keep it as text, press Tab, then Enter.` |
| Typed-date dismiss aria-label | `Keep “<phrase>” as text` |
| Post-save toast | `Due <short date>.` + `Keep as text` |
