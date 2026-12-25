# 004: Time — UI design

- **Status:** Part A reviewed by Claude Code and approved by human, 2026-12-24; Part B reviewed by Claude Code and approved by human, 2026-12-24; Part C written by Claude Code and approved by human, 2026-12-24; Part D written by Claude Code and approved by human, 2026-12-24
- **Spec:** [spec.md](./spec.md)
- **Plan:** [plan.md](./plan.md)
- **Author:** Gemini Neon (Parts A and B), Claude Code (Parts C and D, Part C decided by the human on 2026-12-24)
- **Structure:**
  - **Part A** (sections 1–5, needed before T3): routes & rollout, tokens, date formatting & midnight clock, dates on rows/cards/search/detail, the date picker, and typed dates in "Add a task" (T3, T6).
  - **Part B** (sections B1–B11, needed before T4): calendar frame, agenda, month, day (T4, T5).
  - **Part C** (sections C1–C13, needed before T10): repeat picker, skip, "Only this one" / "This and all later ones", delete choices, undo (T10, T11).
  - **Part D** (sections D1–D8, needed before T12): week, three days, calendar dragging, timeline (T12–T14).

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

---

# Part B — Calendar Frame, Agenda, Month, and Day (T4, T5)

## B1. Route, URL state, navigation, and rollout

### Route and address parameters

- **Route:** `/app/calendar`
- **Page `<title>`:** `Calendar — Daybook`
- **Mobile top bar (`ViewTitle` in `src/app/app/shell/view-title.tsx`):** returns `"Calendar"` when `pathname === "/app/calendar"`.
- **Query parameters:**
  - `view`: active calendar view. Valid values grow per task (table below). Missing, unknown, or not-yet-shipped values default to `agenda` and normalize via `history.replaceState` (no 404 or error banner).
  - `date`: anchor calendar date as `YYYY-MM-DD` (in `userSettings.timeZone`, within `1970-01-01` to `2099-12-31`). Without it, the calendar shows today and goes on at midnight, also in a tab that stays open, so the address is left as it is. An invalid value is taken out with `history.replaceState`.
  - `task`: open task id (`?task=<id>`), using the existing `useOpenTask` and `changeAddress` pattern so `TaskDetail` opens beside/over the calendar and Back closes it.

### Navigation placement

- In `src/app/app/layout.tsx`, inside `<nav aria-label="Primary">`, add `<NavItem href="/app/calendar">Calendar</NavItem>` directly **below `Inbox`** and **above `Search`** (reusing `NavItem` and `CalendarIcon` from `src/app/app/shell/icons.tsx` if icons are shown, matching `Search`).
- No numeric badge on `Calendar` (unlike lists, a calendar has no single open count).
- Active state uses `aria-current="page"` when `pathname === "/app/calendar"`.

### Progressive rollout (no premature controls)

| Milestone | Views on `/app/calendar` | Visible controls |
|---|---|---|
| **T4** | `agenda` only | Sidebar `Calendar` link, calendar frame (`<h1>`, `Previous`, `Today`, `Next`), and Agenda view. Opening, completing and changing tasks work. **No view switcher** is rendered because only one view exists. |
| **T5** | `agenda`, `month`, `day` | View switcher appears with **only** `Agenda`, `Month`, and `Day`. `CalendarAddModal` and every button that opens it, in Agenda too. |
| **T10–T11** *(Part C)* | Same | Repeating indicator and future occurrences appear in all views; repeat actions in `TaskDetail` / `ActionMenu`. |
| **T12–T14** *(Part D)* | Adds `week`, `three-days`, `timeline`, and dragging | View switcher adds `Week` and `Three days` (T12) and `Timeline` (T14); pointer drag added in T13. No buttons, handles, or placeholders for these exist in T4–T5. |

---

## B2. Design tokens (no new tokens required)

Part B reuses the existing semantic tokens in `src/app/globals.css`. Every text/surface pair meets **WCAG AA ≥ 4.5:1**, and every control border, indicator line, and focus ring meets **≥ 3:1** in both light and dark modes:

| Calendar element | Tokens used | Contrast check (light / dark) |
|---|---|---|
| Page & grid surface | `--surface-card` (`#ffffff` / `#18181b`) | — |
| Outside-month cells (Month) & subtle canvas | `--surface-canvas` (`#fafafa` / `#09090b`) with `--ink-secondary` (`#52525b` / `#a1a1aa`) | `7.4:1` / `7.8:1` |
| Today heading / highlight | `--date-today-ink` (`#1d4ed8` / `#93c5fd`) on `--surface-card` | `6.7:1` / `9.8:1` |
| Selected day badge (Month) & active view button | `--accent-primary` (`#18181b` / `#f4f4f5`) with `--accent-primary-ink` (`#ffffff` / `#09090b`) | `17.7:1` / `18.1:1` |
| Default open task block (Month & Day) | `--priority-low-bg` (`#eff6ff` / `#172554`), `border-l-2` `--date-today-ink`, title `--ink-primary`, time `--ink-secondary` | Title `> 14:1` / `> 14:1`; time `7.1:1` / `5.7:1` |
| Priority task block border/tint | Existing `--priority-low-*`, `--priority-med-*`, `--priority-high-*` pairs | All ≥ `4.5:1` (verified in `003-core-tasks/ui.md`) |
| Overdue open task block / header | `--danger-bg` (`#fef2f2` / `#450a0a`), `--danger-border` (`#dc2626` / `#f87171`), `--danger-ink` (`#991b1b` / `#fecaca`) | `7.6:1` / `11.2:1` |
| Completed task block | `--surface-hover` (`#f4f4f5` / `#1f1f23`), `--border-hairline` border, `--ink-secondary` struck-through text | `7.0:1` / `6.4:1` |
| "Now" line & dot (Day) | `--danger-border` (`#dc2626` / `#f87171`) on `--surface-card` | `4.8:1` / `6.4:1` |
| Grid lines & separators | `--border-hairline` (`#e4e4e7` / `#27272a`) | Decorative |

---

## B3. Calendar frame (360px and 1280px)

Rendered inside `<main id="main-content">` (`AppShell` owns the `h-14` mobile top bar below `1024px` and the `w-64` sidebar from `1024px`). Outer wrapper matches `ListTasks`: `flex h-[calc(100dvh-3.5rem)] lg:h-full`. The calendar pane (`flex min-w-0 flex-1 flex-col`, `inert={isCovered}`) sits beside `TaskDetail` when `?task=` is open.

### Layout at 1280px (desktop)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ March 2027               [<] [ Today ] [>]   [ Agenda | ● Month | Day ] [+ ] │
├──────────────────────────────────────────────────────────────────────────────┤
│ (Failures banner if any, scope="calendar")                                   │
│ (Active view fills remaining height, flex-1 min-h-0)                         │
└──────────────────────────────────────────────────────────────────────────────┘
```

- Single toolbar row (`px-6 py-3 border-b border-border-hairline flex items-center gap-3`):
  - Left: `<h1 ref={heading} tabIndex={-1} suppressHydrationWarning className="min-w-0 truncate text-xl font-semibold tracking-tight">` showing the active range title.
  - Right (`ml-auto flex shrink-0 items-center gap-2`):
    1. Date navigation group (`role="group" aria-label="Date navigation"`): `Previous`, `Today` (`secondaryButton`), `Next`.
    2. View switcher *(T5+ only)*: segmented group (`role="group" aria-label="Calendar view"`, same styling as `ViewToggle` in `src/app/app/board/view-toggle.tsx`) with `Agenda`, `Month`, `Day` (`aria-pressed={view === value}`).
    3. *(T5)* Primary `+ Add task` button (`primaryButton`, `PlusIcon` + `"Add task"`).

### Layout at 360px (mobile)

```
┌─────────────────────────────────────────┐
│ [≡]  Calendar                      [🔍] │  ← AppShell mobile bar (h-14)
├─────────────────────────────────────────┤
│ March 2027         [<] [Today] [>]  [+] │  ← Row 1 (px-4 pt-2)
│ [   Agenda   |  ● Month  |    Day     ] │  ← Row 2 (T5+ only, pb-2)
├─────────────────────────────────────────┤
│ (Active view, zero horizontal overflow) │
└─────────────────────────────────────────┘
```

- Width budget at `360px` (`328px` inside `px-4`):
  - Row 1: `<h1>` (`min-w-0 flex-1 truncate text-base font-semibold`) + `Previous` (`size-11`) + `Today` (`h-11 px-2.5`) + `Next` (`size-11`) + `+` icon button (`size-11`, `aria-label="Add task"`). Controls total ~`196px`, leaving ~`132px` for the compact range title (`"March 2027"`, `"Wed, 3 Mar"`, `"3 Mar – 1 Apr"`).
  - Row 2 *(T5+ only)*: 3-column full-width segmented switcher (`grid grid-cols-3`, each button `h-11` = `44px` tall, ~`108px` wide).
  - All controls meet `44×44px` touch targets; the page never scrolls sideways.

### Range title format (`<h1>`)

| View | `≥ 640px` | `< 640px` (`360px`) | `Previous` / `Next` step | `Previous` / `Next` `aria-label` |
|---|---|---|---|---|
| **Agenda** | `3 Mar – 1 Apr` (includes year if outside current year) | Same | −30 / +30 days | `Previous period` / `Next period` |
| **Month** | `March 2027` | `March 2027` | −1 / +1 month (`stepMonths`) | `Previous month` / `Next month` |
| **Day** | `Wednesday, 3 Mar 2027` | `Wed, 3 Mar 2027` | −1 / +1 day | `Previous day` / `Next day` |

- `Previous` sets `aria-disabled="true"` when stepping earlier would cross `1970-01-01`; `Next` sets `aria-disabled="true"` when stepping later would cross `2099-12-31` (matching `hasMonthBeside` in `src/app/app/dates/month.ts`).
- `Today` is always enabled; clicking takes `date` out of the address, so that the calendar follows today again, resets the active day in Month view, and scrolls Day/Agenda to today.

### Behaviour on view or date change

- **Address:** updates `?view=<view>&date=<YYYY-MM-DD>` via `history.pushState` (without reloading the page, preserving `?task=` if open) so browser Back/Forward steps through history and reload restores the exact view and date. Switching views keeps the current `date` anchor.
- **Focus:**
  - Activating `Previous`, `Next`, `Today`, or a view button **keeps focus on that button** so the user can step multiple times without re-tabbing.
  - Keyboard navigation across month boundaries inside the Month grid keeps focus on the newly active day cell.
  - On browser Back/Forward (`popstate`), if the previously focused element unmounted, move focus to `<h1>` (`heading.current?.focus()`).
- **Screen-reader announcement:** calls `useAnnounce()` (`role="status"` in `AppShell`):
  - View change: `"<View> view, <full range>."` (e.g. `"Month view, March 2027."`, `"Day view, Wednesday, 3 March 2027."`, `"Agenda view, 3 March to 1 April 2027."`).
  - Date/range change: `"<full range>."` (e.g. `"April 2027."`, `"Thursday, 4 March 2027."`).

---

## B4. Agenda view (T4)

Same single-column layout at `360px` and `1280px` (`max-w-3xl mx-auto w-full px-4 sm:px-6 py-4`, inside `flex-1 overflow-y-auto`). Built as semantic `<section>` landmarks with `<h2>` headings and `<ul role="list">` lists so it serves as the full accessible representation of the calendar.

```
┌─────────────────────────────────────────────────────────────────────────┐
│ OVERDUE (2)                                                             │
│  [ ]  Pay electricity bill           [Overdue · Yesterday]  [Home]  […] │
│  [ ]  Call clinic                  [Overdue · Today, 09:00] [Inbox] […] │
│                                                                         │
│ TODAY · WED 3 MAR (3)                                             [+]   │
│  [ ]  All day        Prepare slides                         [Work]  […] │
│  [ ]  All day · Day 1 of 3  Conference                      [Work]  […] │
│  [ ]  14:00–15:00    Design review          ↻        [High] [Work]  […] │
│  [x]  11:00          ~~Submit expenses~~                    [Work]  […] │
│                                                                         │
│ FRI 5 MAR (1)                                                     [+]   │
│  [ ]  All day · Day 3 of 3  Conference                      [Work]  […] │
│                                                                         │
│                       [ Load 30 more days ]                             │
└─────────────────────────────────────────────────────────────────────────┘
```

### Sections and ordering

1. **Overdue section:**
   - Shown at the top when `anchorDate <= today` and at least one open overdue task exists. Hidden when empty or when `anchorDate > today`.
   - Heading: `<h2 className="text-xs font-semibold uppercase tracking-wider text-danger-ink">Overdue (<count>)</h2>`.
   - Contains **open** overdue tasks only, sorted oldest due date/instant first (tie-breaker: `id`).
   - An open timed task due earlier today (e.g. `Today, 09:00` at `14:00`) appears in **Overdue** only (not duplicated under Today). If completed, it leaves Overdue and appears under Today as completed.
   - Each row displays `DueBadge` (`Overdue · Yesterday`, `Overdue · Today, 09:00`, etc.).
2. **Day groups:**
   - Initial window covers **30 days** starting at `anchorDate` (`anchorDate` through `addDays(anchorDate, 29)`).
   - **Empty days are left out** (no heading rendered for days with 0 tasks).
   - Day heading (`<h2>`):
     - Visible label: `"Today · Wed 3 Mar"`, `"Tomorrow · Thu 4 Mar"`, `"Yesterday · Tue 2 Mar"`, or `"Fri 5 Mar"` (adding year if different from current year), followed by muted task count `(<count>)`. Today's heading uses `--date-today-ink`.
     - Accessible name: includes the full spoken date and task count via `sr-only` text (e.g. `"Wednesday, 3 March 2027, 3 tasks"`).
     - Right side of day header *(T5)*: compact `+` button (`aria-label="Add task on <full date>"`, `size-11 lg:size-9`).
3. **Order within a day:**
   - **All-day tasks first** (multi-day spans ordered by start date then `id`, then single-day all-day tasks by `id`), followed by **timed tasks** in chronological order of their start instant on that day (or `dueAt` if no start; tie-breaker: `dueAt`, then `id`) so equal times keep the exact same order on every load.
   - Open and completed tasks stay in chronological order (completed tasks remain visible, struck through in `--ink-secondary`, never marked overdue).
4. **Tasks that span multiple days:**
   - Appear in **every day group** they touch within the loaded range.
   - Time/span label:
     - All-day span (`startDate < dueDate`): `"All day · Day <k> of <n>"`.
     - Timed span over midnight:
       - Start day: `"<startTime> →"` (`sr-only`: `"<startTime>, continues to <due date and time>"`).
       - Middle full day(s): `"All day · continues"` (`sr-only`: `"Continues from <start> to <due>"`).
       - End day: `"→ <dueTime>"` (`sr-only`: `"Ends at <dueTime>, started <start date and time>"`).
5. **Agenda task row anatomy:**
   - Reuses `CompleteCheckbox`, `PriorityPill`, `SubtaskProgress`, `TagPills`, `ActionMenu` (`Change date…`, `Move to list…`, `Delete`), and `listNameOf` (list pill, because calendar aggregates all lists). No drag handle (calendar rows have no manual list order).
   - Time column: `w-28 shrink-0 text-xs tabular-nums text-ink-secondary` on `≥ 640px`; stacked on the second line below the title on `< 640px` (`@container/row`, matching `TaskRowContent`).
   - Single-day timed tasks without a start show `<dueTime>` (e.g. `"17:00"`); with a start on the same day show `"<startTime>–<dueTime>"`.
   - **Repeating occurrences (T10):** rows with `occurrenceDate !== null` show a small inline repeat SVG icon (`14×14`, `aria-hidden="true"`) + `sr-only` `"Repeating"`. Future occurrences render with the same row layout.
   - Screen-reader description (`aria-describedby` on the title button) reads: time/span, `"Completed"` or `"Overdue"` when applicable, `"Repeating"` when applicable, `"List: <name>"`, and priority when set.
6. **Empty range state:**
   - When Overdue is empty (or hidden) and 0 tasks exist in the loaded window:
     - Centered message: `"No tasks scheduled in this range."` + `"Add a task for this period, or move to another date."` + *(T5)* `"Add a task"` button (`secondaryButton`, opens `CalendarAddModal` for `anchorDate`). In T4 the second sentence is `"Move to another date."`
7. **Loading more:**
   - Below the last day group (when `loadedEndDate < "2099-12-31"` and total loaded span `< 366` days), render `<button type="button" className={secondaryButton}>Load 30 more days</button>` (clamped so total requested range never exceeds 366 days or `2099-12-31`).
   - While loading: `aria-disabled="true" aria-busy="true"` with label `"Loading more days…"`.
   - On failure: inline `role="alert"` `"Could not load more days."` + `"Try again"` button.

---

## B5. Month view (T5)

7-column calendar grid (`grid-cols-7`) starting on `userSettings.weekStart` (`0` = Sunday, `1` = Monday, `6` = Saturday), using `startOfWeek` (`src/lib/dates/local-date.ts`) and weekday header labels (`<th scope="col" abbr="Monday">Mon</th>` at `≥ 640px`, `Mo` at `< 640px`). Displays all 5 or 6 full weeks covering the month.

### Leading and trailing days outside the month

- Days belonging to the previous or next month are rendered in muted styling (`bg-surface-canvas text-ink-secondary`), with the short month name on the 1st of the next month (e.g. `"1 Apr"`).
- Their tasks **are shown** so multi-day spans and week boundaries stay intact.
- Clicking or arrowing onto an outside-month day moves `date` to that day and switches the displayed month accordingly.

### Desktop layout (`≥ 1024px`)

```
┌─────────┬─────────┬─────────┬─────────┬─────────┬─────────┬─────────┐
│ Mon     │ Tue     │ Wed     │ Thu     │ Fri     │ Sat     │ Sun     │
├─────────┼─────────┼─────────┼─────────┼─────────┼─────────┼─────────┤
│ 1       │ 2       │ (3)  +  │ 4       │ 5       │ 6       │ 7       │
│         │         │ █████████████████████████████         │         │
│         │         │ Conference (3 Mar – 5 Mar)  │         │         │
│         │         │ 14:00 D…│ 09:00 S…│         │         │         │
│         │         │ +2 more │         │         │         │         │
└─────────┴─────────┴─────────┴─────────┴─────────┴─────────┴─────────┘
```

- Full-height flex/grid table filling the calendar pane (`min-h-[6.5rem]` per week row, scrollable vertically only if the window is very short).
- **Day cell header:** day number (`text-xs font-medium tabular-nums`; today with `ring-1 ring-inset ring-date-today-ink font-semibold` and `aria-current="date"`; the active day with `bg-accent-primary text-accent-primary-ink`, the same as below `1024px` and in the date picker) + hover/focus-visible `+` button (`aria-label="Add task on <full date>"`).
- **Task slots (up to 3 visible rows per cell, `24px` high each):**
  - **Spans over days and weeks:** Each week row places multi-day tasks (`startDate < dueDate` or timed tasks crossing midnight) on shared horizontal track rows spanning from their start column to their end column within that week. A span continuing from the previous week uses `rounded-l-none`; continuing into the next week uses `rounded-r-none` and repeats the title on the new week row.
  - **Single-day tasks:** All-day chips first, then timed chips (`<time> <title>`, e.g. `17:00 Send report`). Completed tasks use `--surface-hover` and `line-through text-ink-secondary`. Open overdue tasks use `--danger-bg`, `border-l-2 border-danger-border`, and `"Overdue · "` prefix (or `sr-only` `"Overdue"` when truncated). Repeating tasks (T10) show the compact `12×12` repeat icon.
  - Clicking any task chip opens `TaskDetail` (`?task=<id>`).
- **`"+N more"` overflow and day modal:**
  - When a day has **more than 3** tasks (counting multi-day spans), show the first **2** slots plus `<button type="button" aria-label="Show <N> more tasks on <full date>">+<N> more</button>` in the 3rd slot so every cell keeps uniform height and no task is silently hidden.
  - Clicking `"+N more"` (or pressing `Enter`/`Space` on a desktop day cell) opens a `Modal` (`w-[min(calc(100vw-2rem),26rem)]`, `max-h-[80dvh] overflow-y-auto`):
    - Header: full spoken date (`<h2>`, e.g. `"Wednesday, 3 March 2027"`) + `CloseIcon` button (`aria-label="Close"`).
    - Body: **all** tasks for that day in Agenda order (reusing the Agenda task row component with `CompleteCheckbox`, title button that opens `TaskDetail` and closes the modal, time/span label, list pill, priority, and `ActionMenu`).
    - Footer: `"Open day view"` (`secondaryButton`, switches to `view=day&date=<day>` and closes modal) + `"+ Add task"` (`primaryButton`, opens `CalendarAddModal` for that day).
    - Closing (`Escape` or `×`) returns focus to the trigger (`"+N more"` button or active day cell).

### Mobile & tablet layout (`< 1024px`, tested at `360px`)

```
┌─────────────────────────────────────────┐
│ Mo   Tu   We   Th   Fr   Sa   Su        │
│  1    2   [3]   4    5    6    7        │
│            4    1    1                  │
│  8    9   10   11   12   13   14        │
│ ...                                     │
├─────────────────────────────────────────┤
│ Wed, 3 Mar (4)       [Open day]  [ + ]  │
│ [ ] All day   Prepare slides    [Work]  │
│ [ ] All day · Day 1 of 3 Conference     │
│ [ ] 14:00–15:00 Design review   [Work]  │
│ [x] 11:00     ~~Submit expenses~~       │
└─────────────────────────────────────────┘
```

- **Compact 7-column grid:** each cell is a `<button type="button">` (`min-h-11 w-full` = `44px × ~46.8px` at `360px`), showing:
  - Day number (`text-sm tabular-nums`, today with `ring-1 ring-inset ring-date-today-ink font-semibold`, selected day with `bg-accent-primary text-accent-primary-ink`).
  - Task count directly below the day number when `count > 0` (`text-[11px] leading-none tabular-nums`; uses `--danger-ink` if the day has any open overdue task, `--ink-secondary` otherwise, or `text-accent-primary-ink` on the selected day).
  - `aria-label`: full date and count, e.g. `"Wednesday, 3 March 2027, 4 tasks"` (or `"no tasks"`, `"1 task"`).
- **Selected day list below the grid:**
  - Separated by `border-t border-border-hairline`.
  - Header (`<h2>`): `"<short date> (<count>)"` + `"Open day"` button (`h-11 px-2 text-xs font-medium`) + `+` button (`size-11`, `aria-label="Add task on <full date>"`).
  - Lists **all** tasks for the selected day in Agenda order (using the Agenda row component; no `"+N more"` truncation needed).
  - Empty selected day: `"No tasks on this day."` + `"Add a task"` button.

### Keyboard navigation in Month view (W3C APG Date Picker pattern)

- The `<table role="grid">` is **one Tab stop** (roving `tabIndex={0}` on the active day cell button; `tabIndex={-1}` on all other day cells and desktop inline chips).
- Keys on the active day cell reuse `dayForKey` from `src/app/app/dates/month.ts`:
  - `ArrowLeft` / `ArrowRight`: −1 / +1 day (crosses month boundaries and updates the displayed month + URL `date`).
  - `ArrowUp` / `ArrowDown`: −7 / +7 days.
  - `Home` / `End`: first / last day of the current week row.
  - `PageUp` / `PageDown`: same day in previous / next month (clamped to month end).
  - `Shift + PageUp` / `Shift + PageDown`: same day in previous / next year.
  - `Enter` / `Space`: selects the day at `< 1024px` (updating the list below and announcing `"Selected <full date>, <N> tasks."`); opens the day modal at `≥ 1024px` so keyboard users can reach every task and `"+ Add task"` on that day.

---

## B6. Day view (T5)

Single timed column with hours at both `360px` and `1280px`.

```
┌─────────────────────────────────────────────────────────────────────────┐
│ All day │ [ ] Prepare slides                                    [Work]  │
│         │ [ ] All day · Day 1 of 3 · Conference                 [Work]  │
│         │ +2 more                                                       │
├─────────┼───────────────────────────────────────────────────────────────┤
│  08:00  │                                                               │
│  09:00  │ ┌───────────────────────────────────────────────────────────┐ │
│         │ │ [ ] 09:00–10:30  Sprint planning                   [Work] │ │
│  10:00  │ └───────────────────────────────────────────────────────────┘ │
│  11:00  │ ──●─────────────────────────────────────────────────────────  │ ← Now
│  12:00  │ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│         │ │ [ ] 12:00  Call Sam      │ │ [ ] 12:00–13:00  Lunch       │ │
│  13:00  │ └──────────────────────────┘ └──────────────────────────────┘ │
└─────────┴───────────────────────────────────────────────────────────────┘
```

### All-day area

- Pinned above the scrolling hour track (`border-b border-border-hairline`), with left gutter label `"All day"` (`w-14 sm:w-16 shrink-0 text-xs text-ink-secondary`).
- Shows:
  - All-day tasks on this date (single-day and multi-day spans).
  - Multi-day timed tasks for which this day is a **middle full day** (started on an earlier day and ends on a later day), labelled `"All day · continues"`.
- Shows up to **3** rows by default; if more than 3 exist, shows **2** rows + an inline toggle button `"+<N> more"` (`aria-expanded="false|true"`, expands to show all rows with `"Show fewer"`), so nothing is hidden and the hour grid stays visible on `360px`.
- Empty click / `+` button (`aria-label="Add all-day task on <full date>"`) opens `CalendarAddModal` pre-filled with this all-day date.

### Hours, 23-hour and 25-hour DST days

- Built from **real elapsed instants** in `userSettings.timeZone`, never a fixed `0..23` array (ADR 0013):
  - `dayStart = startOfDay(date, timeZone)` and `dayEnd = startOfDay(addDays(date, 1), timeZone)` (`src/lib/dates/zoned.ts`).
  - Generate one hour slot per `3,600,000 ms` from `dayStart` until `dayEnd`:
    - **Normal day:** 24 rows (`00:00`–`23:00`, height `1440px` at `60px/hour`).
    - **Spring-forward day (23 hours, e.g. Budapest `2027-03-28`):** 23 rows (`00:00`, `01:00`, `03:00`, …, `23:00`; `02:00` is absent; height `1380px`).
    - **Fall-back day (25 hours, e.g. Budapest `2027-10-31`):** 25 rows (`00:00`, `01:00`, `02:00 GMT+2`, `02:00 GMT+1`, `03:00`, …, `23:00`; height `1500px`). The short UTC offset (`timeZoneName: "shortOffset"`) is appended **only** on the two rows of a repeated hour so the user sees why the hour appears twice.
    - **Midnight-skipped day (23 hours, e.g. Santiago `2027-09-05`):** 23 rows starting at `01:00` (first existing moment of the day).
- **Initial scroll:** when Day view mounts or `date` changes, scroll to 1 hour before `now` if viewing `today`, otherwise to `08:00` (or the earliest timed task if before `08:00`). Uses `behavior: "instant"` when `prefers-reduced-motion: reduce`.
- **Instant-based task placement:**
  - `topPx = (clampedStartMs - dayStartMs) / 60_000`
  - `heightPx = Math.max(minBlockPx, (clampedEndMs - clampedStartMs) / 60_000)` where `minBlockPx = 36` on `≥ 1024px` and `44` on `< 1024px` (`min-h-11 lg:min-h-9`).
  - A block that would go past the end of the day because of `minBlockPx`, such as one due at `23:50`, moves up until it ends there. Its text still says the true time.
  - Because placement uses exact UTC instants, every timed task on a 23-hour or 25-hour day appears **exactly once** at its true elapsed position.

### Tasks without a length (no `startAt`, or `startAt === dueAt`)

- Placed with its top edge at `dueAt` (spec: `"shown at its due time"`).
- Rendered as a compact **point block** (`36px` desktop / `44px` mobile), showing the single due time (`"12:00 · Call Sam"`) with a subtle leading dot (`aria-hidden="true"`) to distinguish it from a duration block.
- For overlap packing, its occupied vertical span is its visual height (`36` or `44` minutes) so nearby point tasks do not cover each other.

### Tasks over midnight

- Clamped to `[dayStartMs, dayEndMs]` on each day they touch:
  - **Start day:** runs from `startAt` to `dayEndMs` (bottom edge), `rounded-b-none`, time label `"<startTime> →"`.
  - **Middle full day(s):** shown in the **All-day** area as `"All day · continues"`.
  - **End day:** runs from `dayStartMs` (top edge) to `dueAt`, `rounded-t-none`, time label `"→ <dueTime>"`.
  - A task **with a start** that is due at exactly `dayEndMs` (`00:00` the next day) ends at the bottom of that day and is not on the next day, in every view. Without a start, a task due at `00:00` is on the day that begins then.

### Tasks at the same time (overlapping layout)

- Connected overlapping clusters are packed into equal-width columns (`width: calc(100% / k - 2px)`, `left: calc(col * 100% / k)`), sorted deterministically by start instant ascending, then duration descending, then `id` ascending.
- **Column cap (`"+N more"`):**
  - Maximum side-by-side columns: **3** at `< 640px` (`360px`), **5** at `≥ 640px`.
  - When a cluster exceeds the cap, render the first `cap - 1` columns and place a `"+<N> more"` button (`aria-label="Show <N> more overlapping tasks at <time>"`) in the last column spanning that overlap window. Activating it opens the same `Modal` listing every task in that cluster.

### The "now" line

- Rendered **only when `date === today`** in `userSettings.timeZone`.
- Positioned at `topPx = (now.getTime() - dayStartMs) / 60_000`, updating every minute via `useDates()` (`clock.ts` fires on each full minute and on `visibilitychange`).
- Visual: `2px` line in `--danger-border` across the timed track with an `8px` solid circle on the left edge, `pointer-events-none z-20`, `aria-hidden="true"`.

### Timed task block anatomy & keyboard access to hour slots

- Each timed task block contains `CompleteCheckbox`, a title/time button opening `TaskDetail` (`?task=<id>`), optional overdue `"Overdue"` text, optional repeating icon (T10), and `ActionMenu` (omitted inline when the column is `< 140px` wide; all actions remain in `TaskDetail`).
- **Hour-slot keyboard selection:** clicking an empty hour row opens `CalendarAddModal` pre-filled with that date and hour (`HH:00`). For keyboard users, the hour-slot backdrop is a **single Tab stop** (`role="group" aria-label="Add at a time"` with one `<button aria-label="Add task at <time>">` for each hour, because they open a dialog and do not select; roving `tabIndex`, `ArrowUp`/`ArrowDown` moves by 1 hour, `Home`/`End` jumps to first/last hour, `Enter`/`Space` opens `CalendarAddModal` for that hour) so Tabbing through Day view never forces 24 stops through empty hours.

---

## B7. Adding, opening, and completing tasks from the calendar

### Adding a task on a day or time (`CalendarAddModal`)

- Opened from:
  - Frame `+ Add task` button (pre-fills `anchorDate`, all-day; or `today` if in Agenda on today).
  - Agenda day `+` button or empty-range `"Add a task"` button (pre-fills that day, all-day).
  - Month desktop `+` button, day modal `"+ Add task"`, or mobile selected-day `+` button (pre-fills that day, all-day).
  - Day all-day `+` button (pre-fills that day, all-day) or clicking/pressing `Enter` on an hour slot (pre-fills that day + `HH:00` in `userSettings.timeZone`).
- Uses `Modal` (`w-[min(calc(100vw-2rem),26rem)] p-4`, `labelledBy` heading `"Add task"`):
  - **Pre-filled date line:** `"Due: <formatted date or date and time>"` (using `dueText`).
  - **Title input** (initial focus): reuses `QuickAdd` validation (`TITLE_ERROR_MESSAGE`, no `maxLength`), placeholder `"Add a task… Press Enter to save"`.
  - **Typed dates (T6 is built before T5; this follows Part A section 6 and uses the same component):**
    - `findPhrase(text, { now, timeZone, weekStart })` runs live while typing.
    - When a phrase is recognized, the preview chip (`“<phrase>” → <full date> ×`) appears below the input and announces once after ~400 ms (`"Date detected: <full date>. To keep it as text, press Tab, then Enter."`).
    - Submitting with an active phrase saves the stripped title and the **parsed date** (overriding the pre-filled slot date), and shows the Part A section 6 post-save toast (`"Due <short date>."` + `"Keep as text"`, which restores the full typed title and removes the date).
    - Dismissing the phrase (`×`) before saving keeps the words as text and falls back to the **pre-filled slot date**.
  - **List `<select>`:** `<label>List</label>` using `ListOptions` from `src/app/app/tasks/task-parts.tsx`, defaulting to **Inbox**.
  - **Footer:** `"Cancel"` (`secondaryButton`) and `"Add"` (`primaryButton`, `aria-disabled`/`aria-busy` while saving).
  - On submit: calls `createTask` with the `TaskDates` via `TaskStore` (optimistic), closes the modal, returns focus to the trigger, and announces `"Added “<title>”."` via `useAnnounce()`. On failure: shows `role="alert"` via `<Failures scope="calendar" />` (and rolls back).

### Opening and completing tasks

- **Opening:** every view uses `useOpenTask(view, "calendar")` to set `?task=<id>`, opening the exact same `TaskDetail` component as Lists, Tags, and Search (`w-96` side pane at `≥ 1024px`, `w-96` overlay drawer at `768px–1023px`, full-screen dialog at `< 768px`, `inert` on the background via `useCover`). Closing returns focus to the task trigger (or `<h1>` if the task moved out of the range).
- **Completing / reopening:** `CompleteCheckbox` calls `changes.setCompleted(task, done)` via `TaskStore`.
  - In **Agenda day groups, Month (mobile list & desktop modal), and Day view**, completed tasks **stay in place** (struck through in `--ink-secondary`, overdue badge removed) and focus stays on the checkbox.
  - In **Agenda's Overdue section**, completing an overdue task removes it from Overdue (moving focus to the next Overdue checkbox via `leaveRow`, or to `<h1>` if Overdue becomes empty) and shows it as completed on its due date if that date is in the loaded range.

---

## B8. States, accessibility, and responsive checklist

### Loading and error states

- **Initial route load (`<Suspense>`):** static calendar frame + view-matched skeleton (`motion-reduce:animate-none`, `sr-only` `"Loading calendar…"`):
  - Agenda: 3 day-header bars + 2 task-row bars each.
  - Month: 7×5 grid cells.
  - Day: all-day bar + hour gutter with 3 placeholder blocks.
- **Range or view fetch (`GET /api/web/calendar`):** while fetching a newly selected range, keep the current content as it is, with `aria-busy="true"` on the view container. If it takes longer than 400 ms, `"Loading…"` (`text-xs text-ink-secondary`) shows beside `<h1>`. The text is not made paler: that would be below 4.5:1.
- **Fetch failure:** `role="alert"` banner inside the view: `"Could not load calendar tasks. Please try again."` + `"Try again"` button (`secondaryButton`).
- **Mutation failure:** rolled back by `TaskStore` and surfaced in `<Failures failures={view.failures} scope="calendar" />`.

### Accessibility & responsive guarantees

- **Single `<main>` & heading hierarchy:** `<h1>` = calendar range title; `<h2>` = `"Overdue"`, Agenda day headings, Month mobile selected-day heading, and modal titles (`"+N more"`, `CalendarAddModal`).
- **Keyboard-only:** every toolbar control, Agenda row, Month cell (single Tab stop, W3C APG keys), Day task, Day hour slot (single Tab stop, ArrowUp/ArrowDown), modal, and `TaskDetail` is operable without a pointer.
- **Touch targets:** all interactive controls, checkboxes, Month mobile day cells, and Day mobile task blocks are at least `44×44px` (`h-11` / `min-h-11` / `size-11`) below `1024px`.
- **Light, dark & contrast:** all colours use `globals.css` tokens (section B2); status (`Today`, `Overdue`, `Completed`, `Repeating`) is always expressed in text/labels as well as colour.
- **Reduced motion:** all transitions and skeleton animations use `motion-reduce:transition-none motion-reduce:animate-none`; Day view auto-scroll uses `behavior: "instant"` under `prefers-reduced-motion: reduce`.
- **Zero horizontal page scroll at `360px`:** toolbar, Agenda, Month 7-column grid, and Day single column all fit within `328px` content width.

---

## B9. Copy reference (Part B)

| Area | Element | Copy |
|---|---|---|
| Navigation | Sidebar link & mobile bar | `Calendar` |
| Page metadata | `<title>` | `Calendar — Daybook` |
| Frame | Navigation buttons | `Today`; `aria-label`: `Previous period` / `Next period`, `Previous month` / `Next month`, `Previous day` / `Next day` |
| Frame | View switcher (T5+) | `Agenda`, `Month`, `Day` |
| Frame | Add button | `Add task` |
| Frame | Range announcements (SR) | `<View> view, <full range>.` / `<full range>.` |
| Agenda | Overdue heading | `Overdue (<count>)` |
| Agenda | Day heading (relative) | `Today · <short date>`, `Tomorrow · <short date>`, `Yesterday · <short date>` |
| Agenda | All-day & span labels | `All day`, `All day · Day <k> of <n>`, `All day · continues`, `<startTime> →`, `→ <dueTime>` |
| Agenda | Empty range | `No tasks scheduled in this range.` / `Add a task for this period, or move to another date.` |
| Agenda | Load more / busy / error | `Load 30 more days` / `Loading more days…` / `Could not load more days.` |
| Month | Overflow button | `+<N> more` (`aria-label`: `Show <N> more tasks on <full date>`) |
| Month | Day modal / mobile actions | `Open day view` (modal) / `Open day` (mobile), `+ Add task` |
| Month | Empty selected day (mobile) | `No tasks on this day.` |
| Month | Mobile day select (SR) | `Selected <full date>, <N> tasks.` |
| Day | All-day gutter & collapse | `All day`, `+<N> more`, `Show fewer` |
| Day | Hour slots (SR) | `Add at a time`; each `Add task at <time>` |
| Add modal | Title, button, announcement | `Add task` / `Add` / `Added “<title>”.` |
| Shared | Status labels (SR) | `Completed`, `Overdue`, `Repeating`, `List: <name>` |
| Shared | Loading / load error | `Loading calendar…` (SR) / `Loading…` / `Could not load calendar tasks. Please try again.` + `Try again` |

---

## B10. Spec criteria mapping (Part B)

| Spec criterion (`docs/specs/004-time/spec.md`) | Covered in |
|---|---|
| View and date in address, Back and reload work; Today, Previous, Next in every view | Sections B1, B3 |
| Progressive rollout of views (Agenda in T4, Month & Day in T5; Week/Three days/Timeline later) | Section B1 |
| Weeks start on `weekStart` in settings; days, times, and "now" line use `userSettings.timeZone` | Sections B3, B5, B6 |
| Open and completed tasks in range from every list, none from trash; all-day before timed; deterministic tie-breaking | Sections B4, B5, B6 |
| Task with a start shown over its whole time; timed task without a start shown at its due time | Sections B4, B5, B6 |
| Clock-change days (23h, 25h, skipped midnight): every task shown once at its own time | Section B6 |
| No task silently hidden: `"+N more"` says how many and opens them | Sections B5, B6 |
| Choose a day or time slot to add a task (with typed dates in T6); opening a task shows `TaskDetail` | Section B7 |
| Agenda: Overdue first, day by day from today, empty days left out (desktop & 360px) | Section B4 |
| Month: grid with titles from 1024px; grid with task counts + chosen day's list below at 360px | Section B5 |
| Day: one column with hours at desktop and 360px | Section B6 |
| Works at 360px without horizontal page scroll, light & dark, WCAG AA, reduced motion | Sections B2, B3, B8 |
| Keyboard-only in every view; Month grid uses W3C APG keys and is one Tab stop | Sections B5, B6, B8 |
| Screen reader: day full date + count, task title/time/done/overdue/repeating, range change announcement, Agenda headings & lists | Sections B3, B4, B5, B6, B8 |

---

## B11. Choices (approved by the human, 2026-12-24)

1. **Agenda initial window and paging:** Load **30 days** from `anchorDate`, with `Previous`/`Next` stepping by 30 days and an explicit `"Load 30 more days"` button at the bottom (rather than infinite scroll, which can loop over empty months, or a 7-day window).
2. **Same-day overdue tasks in Agenda:** An open timed task whose due time passed earlier today appears in **`Overdue`** only (not duplicated under `Today`). Completing it moves it out of `Overdue` and into `Today` as completed.
3. **Outside-month days in Month view:** Leading and trailing days of adjacent months are shown in muted style **with their tasks** (unlike `MonthGrid` in `DatePicker`, which leaves them blank), so multi-day bars and week context do not cut off.
4. **Month compact-grid breakpoint:** Use the task-count grid + selected-day list below **`1024px`** (`lg:`, matching `AppShell` and the spec's `From 1024px` table), rather than `768px`, so cells never become cramped on tablets.
5. **Month desktop cell cap & `Enter` action:** Show up to 3 rows per cell (2 tasks + `"+N more"` when a day has > 3 tasks). Both `"+N more"` and pressing `Enter` on a desktop day cell open a `Modal` listing all tasks for that day, keeping the Month grid strictly one Tab stop.
6. **Multi-day timed tasks on middle days in Day view:** A timed task that spans an entire day (started before and ends after) is placed in the **All-day** area as `"All day · continues"` rather than occupying all 24 hours of the timed column.
7. **Overlapping tasks cap in Day view:** Show at most **3** side-by-side columns at `< 640px` and **5** at `≥ 640px`, collapsing additional simultaneous tasks into a `"+N more"` block that opens a modal listing that cluster.
8. **Adding a task from the calendar:** Opens `CalendarAddModal` defaulting the list to **Inbox** (with a list `<select>` to choose another list). In T6, typing a date phrase overrides the pre-filled slot date, and `"Keep as text"` removes the date per spec.
9. **Repeated-hour labels on 25-hour fall-back days:** Append the short UTC offset (e.g. `02:00 GMT+2`, `02:00 GMT+1`) only on the two rows of the repeated hour in Day view so the user can tell them apart.
10. **No date in the address means today:** the calendar then follows midnight by itself. With a date it stays on that date. `"Today"` takes the date out of the address.
11. **Adding from the calendar comes with T5,** as `tasks.md` says. In T4 the agenda shows, opens, completes and changes tasks.

---

# Part C — Repeating tasks (T10, T11)

Examples assume Wednesday 3 March 2027 in Budapest, a week that starts on Monday, and the task "Water plants", due Thu 4 Mar.
The services behind every action exist (T8, T9). Words as in the spec: an **occurrence** is one date of a repeating task, and the **current** one is the
one that lists show.

## C1. Where it is, and what comes when

No new page. In `/app/calendar`, `on=<original date>` beside `task=<id>` says which later occurrence is open (section C6).

| Task | What the user gets |
|---|---|
| **T10** | "Repeat" in the task detail and the task menu, the Repeat dialog, the repeat icon, completing, "Skip this one", "Undo", later occurrences in the calendar |
| **T11** | "Change date…" on repeating tasks with its question, "Delete…" with its choices, "every …" in typed dates |

In T10, a repeating task has no "Change date…" yet: the due date in the detail is plain text with its "×", and the menu leaves the action out. "Delete"
moves the whole task to the Trash, as it does today. No control is shown that does not work yet.

**Menu of a repeating task:** `Change date…` (T11), `Repeat…`, `Skip this one`, then the actions for column and list, and `Delete…` (T11; `Delete` in T10).
Other open tasks with a due date get `Repeat…` after `Change date…`. Tasks without a due date, completed tasks and subtasks do not.

## C2. How a repeating task looks

No new colours. Text pairs are those of sections 2 and B2, all at least 4.5:1.

- **Rows, cards, search:** the repeat icon (two arrows in a circle, `14×14`, `--ink-secondary`, `aria-hidden`) directly after the due date, with `sr-only`
  "Repeating". It keeps its place at 360px: the date is cut off before the icon is.
- **Calendar:** as in B4 to B6. Only open occurrences have the icon. A completed one is a task of its own that does not repeat.
- **Task detail:** a line "Repeat" below "Due":

```
┌ Task details ─────────────────────── [×] ┐
│ [ ] Water plants                         │
│                                          │
│ Due      [ Tomorrow                ] [×] │
│ Repeat   [ ⟳ Every week on Thursday    ] │
│          Next: Thu 11 Mar, Thu 18 Mar    │
│          [ Skip this one ]               │
└──────────────────────────────────────────┘
```

  - The button has the look of the "Due" button, `aria-haspopup="dialog"` and the name `Repeat, every week on Thursday`. Long rules wrap to a second line.
  - A task with a due date that does not repeat says `Does not repeat` in `--ink-secondary`. Without a due date the line is not there.
  - "Next" shows the two occurrences after this one, or `This is the last one.`

## C3. The Repeat dialog

Uses `Modal`, `w-[min(calc(100vw-2rem),22rem)]`, like the date picker. It scrolls on low screens, and a click beside it does nothing. The focus starts on
the first field.

```
┌──────────────────────────────────────┐
│ Repeat                           [×] │
│ Repeats   [ Custom                ▾] │
│ Every     [ 2 ]  [ weeks          ▾] │
│ On        [Mo][Tu][We][TH][Fr][Sa][Su]│
│ Ends      [ On a date             ▾] │
│           [ 2027-06-30             ] │
│ ──────────────────────────────────── │
│ Every 2 weeks on Thursday,           │
│ until 30 June 2027                   │
│ Next dates: Thu 4 Mar, Thu 18 Mar,   │
│ Thu 1 Apr                            │
│ ──────────────────────────────────── │
│ [Stop repeating]    [Cancel] [Save]  │
└──────────────────────────────────────┘
```

1. **Repeats** (`<select>`). The choices come from the due date, so most repeats need one choice and "Save":
   `Every day`, `Monday to Friday`, `Every week on Thursday` (chosen at first), `Every month on the 4th`, `Every year on 4 March`, `Custom`.
   A stored rule that is none of these opens as `Custom`. One that the fields below cannot show (it can only come from another app) is a first choice of its own, in words.
2. **Every** (only with `Custom`): a number from 1 to 999 (`inputMode="numeric"`) and a `<select>` with days, weeks, months, years.
   - **Weeks:** seven toggle buttons, `40×40px`, in the order of the user's week, `aria-pressed`, with the full name of the day, in a group named "On". The last
     one that is pressed cannot be released (`aria-disabled`).
   - **Months:** a radio group "On": `Day [4] of the month`, `The [first ▾] [Thursday ▾]` (first to fourth, last), `The last day`, `The last working day`
     with the line "Monday to Friday. Public holidays are not known." For day 29, 30 or 31: "Shorter months use their last day."
   - **Years:** the date of the task. For 29 February: "Other years use 28 February."
3. **Ends** (`<select>`): `Never`, `On a date` (one `DateField`, that day included), `After a number of times` (1 to 999, "The first date counts").
4. **Preview,** always there: the rule in words (`describeRule`) and the next three dates, with the time if the task has one, or fewer with "Then it ends."
   - **The date does not fit the rule:** "The due date moves from Thu 4 Mar to Mon 8 Mar, the first date that fits." It is ordinary text above the dates.
   - A screen reader hears rule and dates once, 400 ms after the last change (`role="status"`).
5. **Errors,** at their field with `role="alert"`; the focus goes to the first one on "Save":
   "Enter a number from 1 to 999." / "Enter a day from 1 to 31." / "Enter a valid date between 1970 and 2099." / "The end must be on or after the first date."
6. **Save** stays in the dialog until it is saved, as in the date picker, then says "“Water plants” repeats every week on Thursday." The focus goes back to what
   opened it. Failure: "Could not save the repeat. Please try again."

**Changing a rule** opens the same dialog with the rule filled in. It counts from the occurrence that is open, and a line says so: "Changes this one and all
later ones." An end after a number of times shows the times that are left. "Next dates" starts with this occurrence.

**Stop repeating** (left, danger text, only for a task that repeats) asks first, because it has no "Undo": title "Stop repeating?", text "“Water plants”
stays, due Thu 4 Mar. Its later dates go away. Completed ones stay.", buttons "Cancel" and "Stop repeating".

## C4. Completing, undoing, reopening

- **Completing the current one** by its checkbox, in every view. The box is checked for 600 ms and ignores further presses. Then the row shows the next
  date, with an open box, in the same place. So a double click cannot complete two of them. The focus stays on the box.
- The message with "Undo" (8 s) says what happened, because the row looks open again:
  - "Completed “Water plants”. Next: Thu 11 Mar."
  - Missed dates are passed over: "Next: Today."
  - The last one: "Completed “Water plants”. It was the last one." The task then goes to "Completed", like any task.
- **"Undo"** puts back the date, the ticked subtasks and the row: "“Water plants” is due Thu 4 Mar again." If something changed since: "Could not undo: the task
  changed since."
- **The completed one** is in the "Completed" section with its date. Reopening it makes a task of its own, just above the repeating one: "Reopened
  “Water plants” as a task that does not repeat."
- **Subtasks** are open again for the next date. Ticking all of them does not complete the task.
- **Failure:** the row goes back, with "Could not complete “Water plants”. Please try again."

## C5. Skipping

`Skip this one`, in the menu and in the detail, without a question, because it can be undone.

- "Skipped Thu 4 Mar. Next: Thu 11 Mar." with "Undo". After "Undo": "“Water plants” is due Thu 4 Mar again."
- The last one completes the task: "Skipped Thu 4 Mar. It was the last one, so “Water plants” is completed."
- The focus stays on the button that was pressed. If the row is gone, it goes to the next row.

## C6. Later occurrences in the calendar

From today on, every view shows them like other tasks, with the icon. The checkbox completes only that date: "Completed “Water plants” for Thu 18 Mar." with
"Undo". The ones before it stay open.

Opening one shows the same task detail, with that date and this box on top (`--priority-low-bg`, `--priority-low-ink`):

```
│ ┌────────────────────────────────────┐ │
│ │ A later date of a repeating task.  │ │
│ │ The current one is due Thu 4 Mar.  │ │
│ │ [ Open the current one ]           │ │
│ └────────────────────────────────────┘ │
```

- Title, notes, priority, tags and list belong to the whole task. Below the title: "Changes here count for every open date."
- Subtasks are listed without checkboxes, with "Subtasks can be ticked on the current date."
- "Due" has no "×" here, and the date picker no "Remove": both would remove the date of the whole task.
- If the date is over or gone, because of another tab for example: "This date is no longer there." and "Open the current one". Nothing else is shown.
- Closing takes `task` and `on` out of the address and gives the focus back to the row that was opened.

## C7. Changing a date (T11)

"Change date…" opens the date picker as for any task. "Save" with a changed date or time does not save yet. The same dialog then asks, with "Back" to
what was typed:

```
┌──────────────────────────────────────┐
│ Which dates should change?       [×] │
│ Water plants                         │
│ Thu 4 Mar → Fri 5 Mar                │
│                                      │
│ [ Only this one                    ] │
│   The others stay as they are.       │
│ [ This and all later ones          ] │
│   2 dates that you moved one by one  │
│   go back to the rule.               │
│                                      │
│ [Back]                      [Cancel] │
└──────────────────────────────────────┘
```

- The two answers are buttons over the full width, with their explanation as `aria-describedby`. The focus starts on the heading (`tabIndex={-1}`), so that an
  Enter too many does nothing.
- The line about moved dates is there only if there are any (`countMovedOccurrences`). Otherwise: "Completed ones stay." While it is being counted, the
  second button is busy. If that fails: "Could not check the later dates. Please try again."
- For the last occurrence there is no question. Only that one changes.
- **Only this one:** "Only Thu 4 Mar moved, to Fri 5 Mar." If another date is now the earliest, the row shows that one: "Next: Thu 11 Mar."
- **This and all later ones,** when only the time changed or the rule has the new day: it is saved at once. "“Water plants” changed from Fri 5 Mar on."
- **When the rule does not have the new day,** one more step comes before saving, with "Back" and "Save":

```
┌──────────────────────────────────────┐
│ New repeat                       [×] │
│ Friday is not in the repeat, so the  │
│ repeat changes too.                  │
│ On        [Mo][Tu][We][Th][FR][Sa][Su]│
│ Every week on Friday                 │
│ Next dates: Fri 5 Mar, Fri 12 Mar,   │
│ Fri 19 Mar                           │
│ [Back]              [Cancel]  [Save] │
└──────────────────────────────────────┘
```

  - One weekday in the rule: the new one takes its place, and no buttons for the days are shown.
  - Several: the buttons are shown, with the old day exchanged for the new one. The new day stays pressed, because it is the first date.
  - Months and years keep their kind: the 4th becomes the 5th, the first Thursday the first Friday. A fifth weekday becomes the last one. The last day
    becomes a day of the month.
- **From a later occurrence,** "all later ones" makes a second task. The message says so: "“Water plants” now has two tasks: one until Thu 11 Mar, and one from Fri 19 Mar on."
- None of these has "Undo". The question, the preview and "Back" come before saving instead.
- **"×" beside "Due" and "Remove" in the picker** take away the date and the repeat: "Removed due date and repeat." with "Undo", which brings back both.
- Dragging in the calendar (Part D) will ask the same question.

## C8. Deleting (T11)

`Delete…` on a repeating task opens "Delete “Water plants”?", with the choices as buttons over the full width, like in C7. The focus starts on "Cancel".

| Choice | Shown for | Explanation | Then |
|---|---|---|---|
| `Skip this one` | every occurrence | `Only Thu 18 Mar goes away.` | as in C5 |
| `End before this one` | later occurrences | `The last one is Thu 11 Mar.` | "“Water plants” ends on Thu 11 Mar." with "Undo" |
| `Delete the task` (danger) | every occurrence | `Every open date goes to the Trash.` | "Moved “Water plants” to Trash." with "Undo", as today |

Below them: "Completed ones stay." Restoring the task from the Trash brings back its repeat. Subtasks and completed tasks are deleted as today, without a question.

## C9. "Every …" in typed dates (T11)

- **"Add a task"** (sections 6 and B7) recognises the phrases of the spec. The chip shows rule and first date:
  `“every mon and thu” → Every week on Monday and Thursday, from Thu 4 March 2027`. It wraps at 360px.
  - Screen reader: "Repeat detected: every week on Monday and Thursday, from Thu 4 March 2027. To keep it as text, press Tab, then Enter."
  - After saving: "Due Thu 4 Mar, every week on Monday and Thursday." with "Keep as text", which removes the date and the repeat.
- **The date picker** understands them for a task that does not repeat. The line below the field shows rule and first date, and "Save" sets both. The grid and the
  time show the first date.
- For a task that repeats already, the picker does not take the phrase: "To change the repeat, use “Repeat”." So one dialog never asks two questions.

## C10. Keyboard, screen reader, states

- Everything works with Tab, Enter, Space and Escape. In the Repeat dialog each weekday is a Tab stop, as with other toggle buttons. Radio groups use the arrow keys.
- "Escape" closes the dialog without saving, also in the second and third step. When a step changes, the focus goes to its heading.
- Targets are at least `44×44px` below 1024px, except the seven weekdays (`40×40px`, like the days of the date picker, so that a week fits at 360px).
- **Row for a screen reader:** "Water plants, Due: Tomorrow, Repeating". In the calendar as in B4.
- **Loading the rule:** the button "Repeat" in the detail shows a bar like the other fields of the detail. The menu's "Repeat…" opens the dialog with "Loading…"; its
  first field gets the focus once it is there.
- **Changed elsewhere** (`out_of_date`), for every action here: "This repeating task changed meanwhile. Please try again.", and the page reads it again. Nothing is saved.
- **Gone** (`not_found`): "That task no longer exists."
- Light and dark mode use the same tokens. Nothing moves except what `motion-reduce` already turns off.

## C11. Notes for the code

- The browser does not have the rule yet. Lists need only "repeats" and the original date; the detail, the dialog and the calendar also need the rule and the
  touched occurrences. The browser works out the next date itself with the shared engine (ADR 0014).
- Date and "every" in one step (C9) need the service to save both in one transaction, for a new and for an existing task. `startRepeat` alone needs a date that is saved.
- `ActionMenu`, `Modal`, `DateField`, `useUndo` and the weekday names exist. New: `RepeatDialog`, `WeekdayButtons` (C3, C7) and `ChoiceButtons` (C7, C8, Part D).

## C12. Where each criterion of the spec is

| Criterion | Section |
|---|---|
| Every N days, weeks, months, years; weekdays; days of the month; ends | C3 |
| Rule in words, next three dates, a due date that moves | C3 |
| Day 29 to 31, 29 February | C3 |
| One task in lists; later ones in the calendar | C2, C6 |
| Completing, the next date, ahead of time, twice, the last one | C4, C6 |
| "Undo", reopening | C4 |
| "Skip" | C5 |
| "Only this one", "This and all later ones", splitting, weekdays, moved dates | C7 |
| Title, notes, tags and list for every open occurrence | C6 |
| "Skip this one", "End before this one", "Delete the task" | C8 |
| Removing the repeat; removing the date with it | C3, C7 |
| Subtasks per occurrence | C4, C6 |
| "Every …" phrases | C9 |

## C13. Choices (approved by the human, 2026-12-24)

1. **"Repeat" is a dialog of its own,** not part of the date picker. The picker stays short, and each dialog saves one thing.
2. **Ready-made choices first:** most repeats take one choice and "Save". Everything else is under "Custom".
3. **"Repeat" is there only for tasks with a due date,** because the due date is the first occurrence.
4. **A completed box stays checked for 600 ms** before the next date shows, so that a double click does not complete two dates.
5. **"Skip this one" asks nothing,** because it has "Undo". **"Stop repeating" asks,** because it has none.
6. **Changing dates has no "Undo",** as the plan says. The question, the preview and "Back" take its place.
7. **A later occurrence says that it is one,** and that title and notes count for every open date.
8. **Moving to another day changes monthly and yearly rules too,** not only weekdays: the 4th becomes the 5th. The spec names only weekdays.
9. **"Every …" is not read in the date picker of a task that repeats already.** Its rule is changed in the Repeat dialog.
10. **T10 leaves "Change date…" out for repeating tasks** until T11 brings the question.

---

# Part D — Week, three days, dragging, timeline (T12 to T14)

Examples assume Thursday 4 March 2027, 12:00 in Budapest, and a week that starts on Monday. What this part does not mention stays as in Part B: the frame, colours,
loading, errors, opening, completing and adding tasks. No new colours.

## D1. Views and addresses

| View | `view=` | Days | Previous / Next | Heading | Task |
|---|---|---|---|---|---|
| Week | `week` | the week of `date`, by the week start of the settings | 7 days | `1 – 7 Mar 2027` | T12 |
| Three days | `three-days` | `date` and the two days after it | 3 days | `4 – 6 Mar 2027` | T12 |
| Timeline | `timeline` | four weeks from the start of the week of `date` | 28 days | `1 – 28 Mar 2027` | T14 |

- **Order in the view switcher:** `Agenda`, `Month`, `Week`, `Three days`, `Day`, `Timeline`. Only views that work are listed.
- **Where six buttons do not fit** (always below 1024px, and beside an open task), the switcher is a `<select>` with the label "Calendar view" (`h-11`, `lg:h-9`). It
  goes by the width of the bar, as the bar does already, and is beside the date navigation or on a line of its own.
- **Names of the buttons:** `Previous week` / `Next week`, `Previous three days` / `Next three days`, `Previous four weeks` / `Next four weeks`.

## D2. Hours of several days (T12)

Week from 1024px, and three days at every width. Each column is the hours of the day view (B6), with the same rules for placing tasks, the same colours and heights.

```
┌───────┬─────────┬─────────┬─────────┬─────────┬─────────┬─────────┬─────────┐
│       │ Mon 1   │ Tue 2   │ Wed 3   │ (Thu 4) │ Fri 5   │ Sat 6   │ Sun 7   │
│All day│         │         │ Pay bill│ ████ Conference ████████████│         │
│       │         │         │         │ +2 more │         │         │         │
├───────┼─────────┼─────────┼─────────┼─────────┼─────────┼─────────┼─────────┤
│ 11:00 │         │         │         │         │         │         │         │
│ 12:00 │         │         │         │●────────│         │         │         │
│ 13:00 │         │┌───────┐│         │         │┌──┐┌───┐│         │         │
│ 14:00 │         ││Review ││         │         ││A ││+2 ││         │         │
└───────┴─────────┴─────────┴─────────┴─────────┴─────────┴─────────┴─────────┘
```

- **Heads of the columns:** `Thu 4`, as a button that opens the day view. Its name is the full date with the number of tasks: "Thursday 4 March 2027, 5 tasks".
  Today has the ring of the month view and `aria-current="date"`. The heads and the all-day area stay in place while the hours scroll.
- **All-day area:** bars over several days, as in the month (B5), up to three rows. A day with more shows two and `+N more`, which opens the list of that day.
  A timed task is there only on the days that it takes from beginning to end. Each day has its `+` for adding, as in the month.
- **Overlaps:** at most three columns in three days from 1024px, and two in the week and below 1024px. With more, the last one is `+N more`, as in B6.
- **Narrow tasks:** a block under `5rem` has no checkbox and no menu, only title and time. Completing is one step further, in the task detail.
- **The "now" line** goes through today's column only.
- **Opening:** the hours begin where the day view does: an hour before now if today is shown, otherwise at 08:00, or earlier if a task is.
- **Days with 23 or 25 hours:** the hours on the left are those of an ordinary day. A day that is different has its own hours, small, inside its column, and its
  tasks are placed by those. So each task is there once, at its own time, and the other days stay as they are. If all of the hours fit on the left, nothing is added.
- **An empty range** shows its hours, and above them "No tasks scheduled for these days."

### At 360px

- **Three days:** the same, with columns of about `96px`. The heads are two lines: `Thu` and `4`.
- **Week:** seven buttons to choose a day from, then the day view of that day (B6), with its all-day area and hours:

```
┌─────────────────────────────────────────┐
│ 1 – 7 Mar 2027        [<] [Today] [>] + │
│ [ Week                               ▾] │
│  Mo   Tu   We  [Th]   Fr   Sa   Su      │
│  1    2    3   [4 ]   5    6    7       │
│  1         1   [5 ]   3    1            │
├─────────────────────────────────────────┤
│ All day  Prepare slides              +  │
├─────────────────────────────────────────┤
│ 11:00                                   │
│ 12:00 ●──────────────────────────────── │
└─────────────────────────────────────────┘
```

  - The days look like those of the small month (B5), with the number of tasks, at least `44×44px`. Choosing one sets `date` and says "Selected Friday 5 March 2027, 3 tasks."
  - Like in the month, moving from day to day makes no new entry in the history.

### Keyboard and screen reader

- The hours of all columns are **one stop for Tab.** Up and Down go by the hour, Left and Right by the day, Home and End to the first and last hour. Enter adds a
  task there. Left on the first day and Right on the last stay where they are.
- The seven days at 360px are one stop as well, with Left, Right, Home and End.
- Each day is a `<section>` with its full date as `<h2>`, with two lists in it: "All-day tasks" and "Tasks with a time". So a screen reader goes from day to day by heading. A bar over
  several days is read on the first day where it shows, with "Continues to Saturday 6 March".
- The name of an hour has its day: "Add task at 14:00 on Friday 5 March 2027".

## D3. Dragging (T13)

| Where | What it can do |
|---|---|
| Month from 1024px | to another day |
| Day, week, three days: hours | to another time in steps of 15 minutes, and to another day |
| Day, week, three days: all-day area | to another day |
| Week at 360px | to another time, or onto one of the seven days on top |

Open tasks can be dragged, also overdue ones. Completed ones and `+N more` cannot. The agenda, lists of days and the timeline have no dragging. **"Change date…" does all of this without dragging,** in
the menu and in the task detail.

- **What changes:** only when the task is, never how long it takes. A task over several days moves as a whole, by as many days as the pointer does. On another day it
  keeps the time on the clock. If the clocks skip that time, it is moved as in the date picker, and the preview shows it.
- **All-day stays all-day, and timed stays timed.** The other area does not take the task.

**With a mouse:** dragging begins after `5px`, so that a click still opens the task.
**With a finger:** hold for `250ms`, then move. Moving earlier scrolls, as always. The phone vibrates shortly when the task is taken, if it can. The human tried this on a phone
(OnePlus 7, Chrome, 2026-12-25) and decided to keep it: with the `120ms` of lists and boards, scrolling sometimes took a task along.

**While dragging:**

- The task stays where it was, at half strength. A copy follows, with a shadow, on the grid of 15 minutes, and says when it will be: `14:15–15:15`. Where there are no
  hours, a label above the pointer has the title and `Fri 5 Mar, 14:15–15:15`, or `Not moved` where nothing takes the task.
- The day that would take it has `--surface-active`. At the edges, the hours scroll. The page itself never does.
- `Escape`, or letting go outside, puts it back: "Not moved."

**After letting go:**

- It is in its new place at once, and is saved. "Moved “Design review” to Fri 5 Mar, 14:15." with "Undo" for 8 seconds, which gives it its old dates back.
- **Not saved:** it goes back, with "Could not move “Design review”. Please try again." in the usual place for errors.
- **The same place as before:** nothing happens and nothing is said.
- **A repeating task** stays in its new place while the question of C7 is open: "Only this one" or "This and all later ones". "Cancel" puts it back. There is no
  "Back", because there is nothing typed to go back to, and no "Undo" afterwards, as in C7.
- The focus is on the task in its new place. If that is hidden under `+N more`, the focus is there.

With `prefers-reduced-motion` nothing slides back; it is just there.

## D4. Timeline (T14)

Four weeks across, and a row for each task, grouped by list.

```
┌──────────────────────────────────────────────────────────────────────┐
│              │ March 2027                                            │
│              │ 1  2  3 (4) 5  6  7  8  9  10 11 12 13 14 …           │
├──────────────┼───────────────────────────────────────────────────────┤
│ Inbox (2)    │         │                                             │
│              │      [█]│Pay electricity bill                         │
│              │         [█] Prepare slides                            │
│ Work (2)     │         │                                             │
│              │         [███ Conference ███]                          │
│              │         │        [█████ Write report ███████████ →    │
└──────────────┴───────────────────────────────────────────────────────┘
```

- **Size:** a day is at least `40px` wide. The grid scrolls sideways inside its own area, and the page never does. The names of the lists stay at the left (`10rem` from 1024px); below that they are a
  line above their tasks, which stays in view. The days stay on top.
- **Opening:** if today is in the range, it is the second day that can be seen. Today's column has `--surface-active`, its number the ring.
- **Bars** go from the start to the due date, by whole days. A task without a start is one day long. The colours are those of the month. If the title does not fit, it goes on to the
  right of the bar. A bar that goes on outside of the range is cut off straight, with "←" or "→".
- **Rows:** `44px`, from 1024px `32px`. One task each, so nothing overlaps. In a list: by start, then by due date. After 20 tasks: `Show 34 more`, which opens the rest in place.
- **Lists** are in the order of the sidebar, the Inbox first. Lists without tasks in these weeks are left out. None at all: "No tasks scheduled in this range." and "Add a task", as in the agenda.
- **Adding:** the button in the bar. The days in the grid are not buttons.
- **Keyboard and screen reader:** each list is a heading with a list of its tasks. Each bar is a button that opens the task: "Conference, from Thursday 4 March to Saturday 6 March 2027". A
  bar that gets the focus is scrolled into view. The scrolling area can have the focus too, with the name "Timeline", so that the arrow keys scroll it.
- **Later dates of repeating tasks** share the row of their task, each with its own bar.

## D5. Copy reference (Part D)

| Where | Text |
|---|---|
| View switcher | `Week`, `Three days`, `Timeline` |
| Empty range with hours | `No tasks scheduled for these days.` |
| After dragging | `Moved “<title>” to <date or date and time>.` + `Undo` |
| Undone | `“<title>” is due <date> again.` |
| Not saved / put back | `Could not move “<title>”. Please try again.` / `Not moved.` |
| Timeline | `Show <N> more` |

## D6. Notes for the code

- `hoursOf`, `placeTasks` and `HourSlots` of T5 take one day each and are used for every column. `weekSlots` makes the bars of the all-day area.
- From pointer to date is a pure function: a column and minutes since its day began, rounded to 15, and from there to an instant (ADR 0013). It is tested for days of 23 and 25 hours.
- "Undo" after dragging saves the old dates in the ordinary way (`setDates`). Like every other change of dates, it does not check whether another tab changed them meanwhile.
- One request reads the range of each view. The longest is 28 days.

## D7. Where each criterion of the spec is

| Criterion | Section |
|---|---|
| Six views, the address, "Today", "Previous", "Next" | D1 |
| Week and three days from 1024px and at 360px | D2 |
| Clock changes in week and three days | D2 |
| Nothing hidden silently | D2, D4 |
| Dragging, steps of 15 minutes, a failed save, without dragging | D3 |
| Timeline, grouped by list, scrolling in its own area | D4 |
| Keyboard, screen reader | D2, D3, D4 |

## D8. Choices (approved by the human, 2026-12-24)

1. **The view switcher becomes a drop-down list on phones,** because six buttons do not fit.
2. **Very narrow tasks have no checkbox.** You open them to complete them. Otherwise the box would leave no room for the title.
3. **Dragging moves a task and never changes its length.** Pulling at an edge to make it longer is left out. "Change date" does that.
4. **All-day and timed tasks stay what they are when dragged.** Changing one into the other goes through "Change date".
5. **Dragging has "Undo",** although "Change date" has none, because it is easy to let go in the wrong place. Repeating tasks have no "Undo"; they ask first.
6. **No dragging in the timeline, the agenda and the small month.** The spec asks for dragging to another day without naming the views.
7. **A day when the clocks change has its own hours inside its column,** so that no other day moves.
8. **The timeline shows four weeks,** one row for each task, by whole days.
