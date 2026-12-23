# 003: Core tasks — UI design

- **Status:** approved by the human, 2026-12-22, with the changes from Claude Code's review
- **Spec:** [spec.md](./spec.md)
- **Plan:** [plan.md](./plan.md)
- **Author:** Gemini Neon
- **Structure:** **Part A** (sections 1–6, needed before T5) covers design tokens, the app shell & sidebar, list view, subtasks, drag states, task detail, confirmations, undo, and errors. **Part B** (sections 7–10, needed before T8) covers trash, tags, search, and board view. Sections 11–13 give the shared copy reference, accessibility checklist, and per-task rollout map.

---

# Part A — Foundation, shell, lists, tasks, and ordering (T5–T7)

## 1. Routes & progressive rollout

All routes from [plan.md](./plan.md) are **confirmed unchanged**:

| Route | Purpose | Ships in |
|---|---|---|
| `/app` | Inbox (list or board view for the user's Inbox) | T5 (shell + empty state), T6 (tasks) |
| `/app/lists/[listId]` | List or board view for a user list | T5 (shell + empty state), T6 (tasks), T11 (board) |
| `/app/trash` | Trash (deleted tasks and lists) | T8 |
| `/app/tags/[tagId]` | Tag view (tasks with that tag across all non-trashed lists) | T9 |
| `/app/search` | Full-text search (`?q=...`) | T10 |
| `/app/settings` | User settings (existing page, now inside the sidebar shell) | Existing (kept in T5) |

**The open task is in the URL:** task detail opens as `?task=<id>` on the page it was opened from. The browser's Back button then closes it (on a phone it fills the screen, so Back must not leave the list), and a reload keeps it open. An id that is not there shows the "Not found" state of section 5.

**No dead links or premature actions:** every merge deploys to production. Sidebar links and action buttons appear **only in the task that implements them** (no Trash link or Delete buttons before T8; no Tags section before T9; no Search link before T10; no Board view toggle before T11).

---

## 2. Design tokens (light and dark via `prefers-color-scheme`)

Define semantic CSS custom properties in `src/app/globals.css` (mapped into Tailwind v4 `@theme inline`) so components use semantic tokens instead of raw palette classes.

Every text/surface pair below meets **WCAG AA ≥ 4.5:1**. Every control border, priority icon/badge, and focus ring meets **≥ 3:1**. Hairline dividers are decorative and have no minimum.

### Surfaces, ink & borders

| Token | Light (`:root`) | Dark (`prefers-color-scheme: dark`) | Usage |
|---|---|---|---|
| `--surface-canvas` | `#fafafa` (`zinc-50`) | `#09090b` (`zinc-950`) | App canvas, board background |
| `--surface-sidebar` | `#f4f4f5` (`zinc-100`) | `#111113` | Left navigation sidebar |
| `--surface-card` | `#ffffff` | `#18181b` (`zinc-900`) | Main list sheet, board cards, detail pane, dialogs |
| `--surface-hover` | `#f4f4f5` (`zinc-100`) | `#1f1f23` | Row hover, sidebar item hover (dark differs from `--surface-active`, so hover and selection can be told apart) |
| `--surface-active` | `#e4e4e7` (`zinc-200`) | `#27272a` (`zinc-800`) | Active sidebar item, selected task row |
| `--ink-primary` | `#09090b` (`zinc-950`) | `#fafafa` (`zinc-50`) | Titles, headings, primary labels |
| `--ink-secondary` | `#52525b` (`zinc-600`) | `#a1a1aa` (`zinc-400`) | Subtitles, counts, metadata, completed titles |
| `--ink-muted` | `#52525b` (`zinc-600`) | `#a1a1aa` (`zinc-400`) | Placeholders (kept ≥ 4.5:1 on card surface) |
| `--border-hairline` | `#e4e4e7` (`zinc-200`) | `#27272a` (`zinc-800`) | Panel dividers, row separators (decorative) |
| `--border-control` | `#71717a` (`zinc-500`) | `#71717a` (`zinc-500`) | Inputs, selects, checkboxes, secondary buttons (≥ 3:1) |
| `--accent-primary` | `#18181b` (`zinc-900`) | `#f4f4f5` (`zinc-100`) | Primary buttons, drop indicator line |
| `--accent-primary-ink` | `#ffffff` | `#09090b` (`zinc-950`) | Text on `--accent-primary` |
| `--focus-ring` | `#18181b` (`zinc-900`) | `#fafafa` (`zinc-50`) | `outline-2 outline-offset-2` on `:focus-visible` |

### Status & priority tokens

Priority **never relies on colour alone**: always show a readable label (in detail/menus) or a compact badge with `aria-label` (in list/board rows).

| Token | Light | Dark | Usage |
|---|---|---|---|
| `--priority-low-ink` | `#1d4ed8` (`blue-700`) | `#93c5fd` (`blue-300`) | Low priority badge/border |
| `--priority-low-bg` | `#eff6ff` (`blue-50`) | `#172554` (`blue-950`) | Low priority pill surface |
| `--priority-med-ink` | `#b45309` (`amber-700`) | `#fcd34d` (`amber-300`) | Medium priority badge/border |
| `--priority-med-bg` | `#fffbeb` (`amber-50`) | `#451a03` (`amber-950`) | Medium priority pill surface |
| `--priority-high-ink` | `#b91c1c` (`red-700`) | `#fca5a5` (`red-300`) | High priority badge/border |
| `--priority-high-bg` | `#fef2f2` (`red-50`) | `#450a0a` (`red-950`) | High priority pill surface |
| `--danger-bg` | `#fef2f2` (`red-50`) | `#450a0a` (`red-950`) | Error banners, destructive hover |
| `--danger-border` | `#dc2626` (`red-600`) | `#f87171` (`red-400`) | Invalid control border (≥ 3:1) |
| `--danger-ink` | `#991b1b` (`red-800`) | `#fecaca` (`red-200`) | Error text, destructive button text |
| `--danger-solid` | `#b91c1c` (`red-700`) | `#dc2626` (`red-600`) | Destructive confirm button (`#ffffff` ink) |
| `--success-ink` | `#047857` (`emerald-700`) | `#34d399` (`emerald-400`) | Saved / restored status text |
| `--toast-bg` | `#18181b` (`zinc-900`) | `#fafafa` (`zinc-50`) | Floating undo toast surface |
| `--toast-ink` | `#fafafa` (`zinc-50`) | `#09090b` (`zinc-950`) | Floating undo toast text |

### Typography, spacing, motion & icons

- **Fonts:** `Geist` (`--font-geist-sans`) for all UI copy; `Geist Mono` (`--font-geist-mono`) only if numeric counts need tabular alignment (`tabular-nums`).
- **Scale:** Page `<h1>` `text-xl font-semibold tracking-tight` (`20px`); section headings `text-xs font-semibold uppercase tracking-wider text-(--ink-secondary)`; task row title `text-sm font-normal leading-5` (`14px`); metadata/chips `text-xs` (`12px`).
- **Radii:** `rounded-xl` dialogs & cards, `rounded-lg` buttons, inputs, sidebar items & task rows, `rounded-full` tag chips & priority pills.
- **Touch targets:** minimum `44px` (`h-11` / `min-h-11`) for mobile buttons, checkboxes (via `p-2.5` hit area around a `18px` visual box), and primary form controls; `40px` (`h-10`) minimum for sidebar rows and desktop toolbar buttons.
- **Busy buttons:** per Phase 1 (`002-auth/ui.md`), use `aria-disabled="true"` and `aria-busy="true"` (never the `disabled` attribute) while an action runs, ignoring duplicate clicks in the handler so keyboard focus stays put.
- **Motion:** subtle `150ms` transitions; honour `prefers-reduced-motion` (`motion-reduce:transition-none motion-reduce:animate-none`).
- **Icons:** small inline SVGs (`16×16` or `18×18`, `stroke="currentColor"`, `strokeWidth="1.75"`, `aria-hidden="true"`). No icon library dependency.

### Page `<title>` metadata

- `/app` → `Inbox — Daybook`
- `/app/lists/[listId]` → `<List name> — Daybook` (fallback `List — Daybook`)
- `/app/trash` → `Trash — Daybook`
- `/app/tags/[tagId]` → `#<Tag name> — Daybook` (fallback `Tag — Daybook`)
- `/app/search` → `Search — Daybook`
- `/app/settings` → `Settings — Daybook`

---

## 3. App shell & sidebar (T5)

### Responsive layout

- **Desktop (`≥ 1024px`, `lg:`):** 2-column (or 3-column when a task detail pane is open):
  - Fixed left sidebar (`w-64 shrink-0`, `256px`, scrollable independently).
  - Center `<main id="main-content" tabIndex={-1}>` (`flex-1 min-w-0`), owned **once by `src/app/app/layout.tsx`**.
  - Right task detail pane (`w-96 shrink-0 border-l`, `384px`) rendered inside `<main>` alongside the list/board when a task is selected.
- **Mobile & Tablet (`< 1024px`, `360px`–`1023px`):**
  - Compact top bar (`h-14`, `border-b`) with: left = hamburger button (`aria-label="Open navigation"`, `aria-expanded`, `aria-controls="app-sidebar"`), center/left = current view title (truncated), right = quick action (e.g. search icon in T10).
  - Sidebar opens as a slide-over drawer (`w-[280px] max-w-[85vw]`, backdrop `bg-black/40`, `role="dialog" aria-modal="true" aria-label="Navigation"`), closes on backdrop click, `Escape`, or route navigation, returning focus to the hamburger button.
  - Task detail opens as a full-viewport sheet (`fixed inset-0 z-40` on `< 768px`, or `w-96` right drawer on `768px`–`1023px`) with a `"Back"` / `"Close"` button.

```
Desktop (≥ 1024px):
┌──────────────┬───────────────────────────────────────┬─────────────────────┐
│ Daybook      │ Inbox                    [List|Board] │ Task detail     [×] │
├──────────────┼───────────────────────────────────────┼─────────────────────┤
│ [Inbox]   12 │ [+ Add a task…                      ] │ [ ] Task title      │
│ [Search] T10 │ ───────────────────────────────────── │                     │
│              │ :: [ ] Buy coffee beans        [High] │ Priority  [High  ▾] │
│ LISTS    [+] │ :: [ ] Draft Q3 roadmap    2/4  [Med] │ List      [Inbox ▾] │
│  ▸ Work  […] │ :: [ ] Call dentist                   │ Tags   #home [+Tag] │
│    Roadmap   │                                       │                     │
│    Hiring    │ ▸ Completed (14)                      │ Notes               │
│  Personal    │                                       │ ┌─────────────────┐ │
│  Groceries   │                                       │ │ Plain text…     │ │
│              │                                       │ └─────────────────┘ │
│ TAGS  T9 [+] │                                       │ Subtasks (2/4)      │
│  #home       │                                       │ [x] Step 1          │
│  #urgent     │                                       │ [ ] Step 2          │
│              │                                       │ [+ Add subtask…]    │
├──────────────┤                                       ├─────────────────────┤
│ Trash    T8  │                                       │ [Move…]   [Delete]  │
│ Settings     │                                       │                     │
│ Sign out     │                                       │                     │
└──────────────┴───────────────────────────────────────┴─────────────────────┘
```

### Sidebar contents & interactions

1. **Skip link:** First focusable element in `src/app/app/shell/app-shell.tsx`: `Skip to main content` → `#main-content`. `inert` while the drawer is open.
2. **Brand row:** `Daybook` wordmark (not `<h1>`) at top of sidebar.
3. **Primary links (`<nav aria-label="Primary">`):**
   - `Inbox` → `/app` (shows open task count if > 0; `aria-current="page"` when active). Cannot be renamed, moved into a folder, or deleted.
   - `Search` → `/app/search` *(added in T10)*.
4. **Lists & folders section:**
   - Section header: `Lists` with two compact icon/text buttons: `+ List` (`aria-label="New list"`) and `+ Folder` (`aria-label="New folder"`).
   - **Folders:** collapsible disclosure button (`aria-expanded="true|false"`), folder name (truncated with `title`), and `…` menu button (`aria-label="Actions for folder <name>"`) containing:
     - `Rename` (opens inline input or small rename dialog)
     - `New list in folder`
     - `Move up` / `Move down` (`aria-disabled="true"` at the top/bottom, so the menu keeps its shape)
     - `Delete folder` opens a confirmation dialog: `"Delete folder “<name>”?"`, `"Its lists will be kept, outside the folder."`, button `"Delete folder"`.
   - **Lists (root or inside a folder):** link to `/app/lists/[listId]` (`aria-current="page"` when active), list name, optional open task count, and `…` menu button (`aria-label="Actions for list <name>"`) containing:
     - `Rename`
     - `Move up` / `Move down` (within its folder or root)
     - `Move to folder…` (submenu or select: `No folder (top level)` + existing folders)
     - `Delete list` *(added in T8)* — moves list and its tasks to Trash immediately with Undo toast. If that list is open, go to `/app` first.
   - **Order:** folders come first, then the lists in no folder. Folders are open by default; a closed folder opens when the current list is inside it. The open state is not kept after a reload in Phase 2.
   - **Inline creation / rename form:** clicking `+ List` or `+ Folder` opens a compact inline input (`placeholder="List name"` / `"Folder name"`, `Enter` saves, `Escape` cancels, `Save` / `Cancel` buttons for touch/mouse). Validation error (empty after trim or > 100 chars): `"Name must be between 1 and 100 characters."` shown below input with `role="alert"`, keeping what the user typed.
   - **After adding a list:** it opens (`/app/lists/[listId]`), the drawer closes, and the focus goes to `<main>`. Adding a folder does not open anything; the focus goes back to `+ Folder`.
5. **Tags section** *(added in T9)*: see Part B, section 8.
6. **Footer utilities** (pinned at bottom of sidebar, separated by `--border-hairline`):
   - `Trash` → `/app/trash` *(added in T8)*
   - `Settings` → `/app/settings`
   - `Sign out` button (same busy state + full-page `window.location.replace("/")` + inline error banner as Phase 1).
7. **Loading state (`<Suspense>`):** sidebar renders static frame (`Daybook`, `Inbox` placeholder, `Settings`, `Sign out`) with 3 subtle `h-8 rounded-lg` skeleton rows (`motion-reduce:animate-none`) while lists/folders load.

---

## 4. List view, quick add, subtasks, and drag states (T6 & T7)

### Header bar (inside `<main>`)

- Left: `<h1>` with the list name (`Inbox` or `<List name>`), truncated cleanly on mobile.
- Right:
  - List actions `…` menu (for non-Inbox lists: `Rename`, `Move to folder…`, and in T8 `Delete list`).
  - View toggle segmented control `List` / `Board` *(added in T11)*.

### Quick-add bar (top of list)

- Always visible at the top of the open list, sticky or fixed above the virtualised scroll container so adding tasks never requires scrolling.
- Single-line `<form>` with `<label htmlFor="quick-add" className="sr-only">Add a task</label>`, `<input id="quick-add" placeholder="Add a task… Press Enter to save" />`, and an `"Add"` submit button (`h-11`).
- **On Enter / submit:**
  - Client generates `uuidv7()` for the new task, inserts it optimistically at the **top of the open list** (the server gives it the first place too, so it is still there after a reload), clears the input, and **keeps focus in `#quick-add`** so the user can type the next task immediately. A task moved here from another list also arrives at the top. Subtasks are added at the end of their parent.
  - **Validation error** (empty after trim or > 500 chars or contains NUL): do not submit; show inline `role="alert"` (`"Title must be between 1 and 500 characters."`) and keep what the user typed in `#quick-add`.
  - **Save failure:** roll back the optimistic row and show a `role="alert"` banner `"Could not add “<title>”."` with `"Try again"` and `"Dismiss"`. The title stays in the banner and is not put back in the input: the user may already be typing the next task there. One line per failed task.

### Virtualised open-tasks list (`@tanstack/react-virtual`)

- **No `maxLength` on any text field in this doc.** It cuts a long paste without a word, and the spec wants the message and the user's text kept. The rules are checked on submit.
- Scroll container fills remaining viewport height (`flex-1 overflow-y-auto`), rendering **at most 200 DOM rows** (overscan ~10–15 rows) even with 5,000 tasks.
- **Loading more pages:** when scrolling within ~10 rows of the end of loaded tasks and `hasMore` is true, fetch the next page from `GET /api/web/...` (keyset cursor). Show a subtle `"Loading more tasks…"` row at the bottom; if the page fetch fails, show `"Could not load more tasks."` with a `"Try again"` button.
- **Empty list state:** centered calm message inside the list area:
  - Open list empty, no completed tasks: `"No tasks yet."` + `"Type a title above and press Enter to add your first task."`
  - All tasks completed: `"All caught up."` + `"Add another task above, or open Completed below."`

### Task row anatomy (`min-h-12`, single visual line for predictable virtualisation)

```
┌─────────────────────────────────────────────────────────────────────────┐
│ [::] [ ]  Draft Q3 roadmap                         [2/4] [Medium]  […]  │
└─────────────────────────────────────────────────────────────────────────┘
```

1. **Drag handle** *(added in T7)*: `::` 6-dot grip button (`aria-label="Reorder <title>"`, `aria-roledescription="draggable"`, keyboard-focusable, `min-w-9 h-9` or `h-10` on touch). Visible on hover/focus on desktop, always visible on touch devices (`pointer: coarse`).
2. **Completion checkbox:** `<input type="checkbox">` (or `role="checkbox"`) with `aria-label="Complete <title>"` (or `"Reopen <title>"`), `44×44px` hit target, visual `18×18px` rounded box with `--border-control` (tinted with priority colour when priority > 0).
3. **Title button:** `<button type="button">` filling remaining width (`truncate text-left`), opens the Task Detail pane for this task. Clicking the row selects it (`aria-current="true"` / `--surface-active` highlight).
4. **Compact right metadata (optional, single line):**
   - Subtask progress pill if task has subtasks: e.g. `2/4` (`aria-label="2 of 4 subtasks completed"`).
   - Tag chips *(added in T9)*: up to 2 compact `#tag` pills (`+N` if more).
   - Priority pill (only when priority is Low, Medium, or High): `Low`, `Medium`, or `High` using priority tokens.
5. **Row actions `…` button:** (`aria-label="Actions for <title>"`) opening a keyboard-accessible menu:
   - `Move up` / `Move down` *(T7)*
   - `Move to list…` *(T6)*
   - `Delete` *(T8)*

### "Completed" section

- One disclosure bar, `<button aria-expanded="true|false">` `"Completed (<count>)"`, fixed at the bottom of the list area, **below** the scroll container of the open tasks. It is reachable without scrolling past 5,000 rows. Hidden when the count is 0.
- Expanded, it takes the lower half of the list area with its own scroll (below `768px`: the whole list area, under the quick-add bar). It is virtualised too: open and completed rows **together** stay within 200 DOM rows.
- When expanded, shows completed tasks **most recently completed first**, loaded via keyset pagination (`GET /api/web/...`), with checked checkbox (`Reopen <title>`), struck-through `--ink-secondary` title, and clickable to open Task Detail.

### Drag-and-drop states & screen-reader announcements (T7)

- **Lifted / dragging:** elevated card shadow (`shadow-md`), `bg-(--surface-card)`, `ring-2 ring-(--focus-ring)`, `opacity-95`.
- **Drop placeholder / indicator:** `2px` solid `--accent-primary` horizontal line (or dashed slot in board view) showing exact destination.
- **Keyboard reordering:**
  - Focus drag handle → press `Space` to lift → `ArrowUp` / `ArrowDown` to move → `Space` or `Enter` to drop → `Escape` to cancel.
  - Also available via the row `…` menu (`Move up`, `Move down`, `Move to list…`) for one-click / non-drag keyboard use.
- **Screen-reader live region** (`aria-live="assertive"` / library's `announce`, mounted from the start):
  - On lift: `"Picked up <title>. Position <n> of <total>. Use arrow keys to move, Space to drop, Escape to cancel."`
  - On move: `"<title> moved to position <n> of <total>."`
  - On drop: `"Dropped <title> at position <n> of <total>."`
  - On cancel: `"Move cancelled. <title> returned to position <n>."`
  - On failed save rollback (`role="alert"`): `"Could not move <title>. Returned to its previous position."`

---

## 5. Task detail pane (T6)

Opens when clicking a task (or subtask) from any view (List, Completed, Tag, Search, Board). Loads full `notes` and `subtasks` on demand (`plan.md`: list pages omit notes).

### Layout & fields

- **Header bar:**
  - Completion checkbox (`Complete <title>` / `Reopen <title>`).
  - If viewing a **subtask**: breadcrumb button `"← Back to <parent title>"` above the title so the user can return to the parent task.
  - Close button `×` (`aria-label="Close task details"`, `Escape` also closes and returns focus to the task row, or to the `<h1>` if the row is gone). Closing saves unsaved text first; if that text is invalid or the save fails, the pane stays open with the error.
- **Focus and role:** from `1024px` the pane is `<section aria-label="Task details">` beside the list and does not trap focus. Below that it covers the list: `role="dialog" aria-modal="true"`, focus trapped. In both, opening moves focus to the close button, not into the title, so a phone keyboard does not pop up.
- **Title field:** `<label className="sr-only" htmlFor="detail-title">Task title</label>` + editable text input / auto-growing textarea. Saves on blur or `Enter` (single line); shows inline `role="alert"` `"Title must be between 1 and 500 characters."` if invalid and keeps the typed text.
- **Metadata controls** (compact vertical key-value rows):
  - **Priority:** `<select id="detail-priority">` with `None` (`0`), `Low` (`1`), `Medium` (`2`), `High` (`3`). Saves immediately on change (optimistic with rollback).
  - **List:** `<select id="detail-list">` listing `Inbox` + all non-trashed lists (grouped by folder name if in a folder). Changing moves the task (and its subtasks) to the chosen list. Hidden for subtasks (subtasks stay in their parent's list).
  - **Column** *(added in T11, shown only when the task's list has columns and the task is not a subtask)*: `<select id="detail-column">` with `No column` + the list's columns.
  - **Tags** *(added in T9)*: current tag pills (each with an `×` button `aria-label="Remove tag <name>"`) + `"Add tag"` combobox/picker to attach an existing tag or create a new one inline.
- **Notes field:**
  - `<label htmlFor="detail-notes">Notes</label>` + plain-text `<textarea id="detail-notes" rows={6} placeholder="Add notes…" />`.
  - Saves by itself 1 second after typing stops, and on blur. A mounted `role="status"` shows `"Saving…"` / `"Saved."`. On validation error (> 20,000 chars): inline `role="alert"` `"Notes must be at most 20,000 characters."`. On a failed save: `"Could not save change. Please try again."` with `"Try again"`. Both keep the typed text. Leaving the site with unsaved notes triggers the browser's own warning.
- **Subtasks section** *(shown only on top-level tasks; hidden on subtasks because subtasks are 1 level deep)*:
  - Heading: `Subtasks` with progress count (`2/4`).
  - Ordered list of subtasks: each row has drag handle / `Move up` / `Move down` *(T7)*, completion checkbox, clickable title (opens the subtask in the detail pane), priority pill (if set), and `Delete` *(T8)*.
  - Quick-add subtask input (`placeholder="Add a subtask…"`, `Enter` adds and keeps focus in the input).
  - Behaviour note from `spec.md`: completing a parent task completes its open subtasks; reopening the parent does **not** reopen them; completing all subtasks does **not** complete the parent.
- **Footer bar:**
  - Subtle `role="status"` save indicator (`"Saving…"` / `"Saved."`).
  - `Delete task` button *(added in T8)* — soft-deletes immediately and closes the detail pane, showing the Undo toast.
- **States:**
  - **Loading details:** title & checkbox show immediately from list cache; notes and subtasks show 2–3 skeleton lines (`"Loading details…"` `sr-only`).
  - **Load error:** inline `role="alert"` `"Could not load task details."` + `"Try again"` button.
  - **Not found (e.g. deleted in another tab):** `"This task is no longer available."` + `"Close"` button.

---

## 6. Confirmations, undo toast, and error feedback (T5–T8)

### Floating Undo toast (for soft deletes, T8)

- Fixed bottom-center (`bottom-4 left-1/2 -translate-x-1/2 z-50`, `max-w-md w-[calc(100%-2rem)]`), styled with `--toast-bg` / `--toast-ink`, `rounded-xl shadow-lg px-4 py-3 flex items-center justify-between gap-4`.
- Live region (`role="status" aria-live="polite"`) mounted from initial shell render.
- Copy:
  - Task deleted: `"Moved “<title>” to Trash."` + `"Undo"` button.
  - List deleted: `"Moved list “<name>” to Trash."` + `"Undo"` button.
- Visible for **8 seconds**, timer pauses on hover or keyboard focus, closes on dismiss `×`, or on `Escape` while focus is inside it (elsewhere `Escape` closes the task detail). A new deletion replaces the toast; the earlier item is still in the Trash. Clicking `"Undo"` calls restore immediately.

### Confirmation modal dialog (for destructive / structural actions)

Used for: deleting a folder (T5), deleting a tag (T9), deleting a board column (T11), deleting an item for good (T8), and emptying the trash (T8).

- Accessible modal (`<dialog>` or `role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby="dialog-desc"`), backdrop `bg-black/50`, `max-w-md w-full rounded-xl bg-(--surface-card) p-6 shadow-xl`.
- **Focus management:** on open, move focus to the **`Cancel`** button (never the destructive button) so an accidental `Enter` cannot destroy data; trap `Tab` inside the dialog; `Escape` closes and returns focus to the trigger button.
- **Buttons:** right-aligned `Cancel` (secondary) and destructive action button (`bg-(--danger-solid) text-white`, busy state via `aria-disabled`/`aria-busy` while running).

### Inline error banners

- Action failures (failed move, failed save, failed restore) show a `role="alert"` banner at the top of the active view (or inside the dialog if the dialog's action failed) with plain copy and a clear recovery path; never leave optimistic UI diverged from server state.

---

# Part B — Trash, tags, search, and board view (T8–T11)

## 7. Trash (`/app/trash`, T8)

### Layout

- **Header:** `<h1>Trash</h1>`, subtitle `"Deleted tasks and lists stay here until you restore them or delete them for good."`, and right-aligned `"Empty trash"` button (`text-(--danger-ink) border border-(--border-control)`, hidden when trash is empty).
- **Item list:** keyset-paginated (same `"Loading more…"` pattern as lists), ordered **most recently deleted first**. Shows only top-level deletion groups (`deletion_id = id`):
  - **Deleted list row:** folder/list icon, list name, badge `"List"`, subtitle e.g. `"Deleted <relative or short date> · Includes <N> tasks"` (or `"Deleted list"`), buttons **`Restore`** and **`Delete for good`**.
  - **Deleted task row:** task icon, title (or `"Subtask"` label if it was a subtask), subtitle showing original list name (or `"Will restore to Inbox"` if its original list is also in the trash), plus `"Includes <N> subtasks"` if applicable, buttons **`Restore`** and **`Delete for good`**.
- **Interactions & states:**
  - After an item leaves the page, focus goes to the next row, or to the `<h1>` when none is left.
  - **Restore:** immediate (busy button `"Restoring…"`). Removes row from Trash and announces in `role="status"`: `"Restored “<name>”."` (or `"Restored “<title>” to Inbox."` when its original list is deleted).
  - **Delete for good:** opens confirmation dialog:
    - Title: `"Delete “<name>” for good?"`
    - Body: `"This cannot be undone."` (for a list: `"This list and the tasks deleted with it will be permanently removed. Tasks you deleted separately before it will stay in the Trash. This cannot be undone."`)
    - Confirm button: `"Delete for good"`.
  - **Empty trash:** opens confirmation dialog:
    - Title: `"Empty trash?"`
    - Body: `"All items in the Trash will be permanently deleted. This cannot be undone."`
    - Confirm button: `"Empty trash"`.
  - **Empty state:** `"Trash is empty."` + `"Deleted tasks and lists will appear here."`
  - **Loading state (`<Suspense>`):** heading + 4 skeleton rows (`"Loading trash…"` `sr-only`).
  - **Error state:** `role="alert"` banner `"Could not complete that action. Please try again."`

---

## 8. Tags (Sidebar + `/app/tags/[tagId]`, T9)

### Sidebar Tags section

- Below `Lists`, heading `Tags` with `+ Tag` button (`aria-label="New tag"`).
- Inline creation form (`placeholder="Tag name"`). Validation errors:
  - Empty or > 50 chars: `"Tag name must be between 1 and 50 characters."`
  - Duplicate (case-insensitive): `"A tag with that name already exists."`
- Each tag item: link to `/app/tags/[tagId]` (`#<name>`, `aria-current="page"` when active) + `…` menu (`Rename`, `Delete tag`).
- **Delete tag confirmation dialog:**
  - Title: `"Delete tag “#<name>”?"`
  - Body: `"This removes the tag from all tasks. The tasks themselves will not be deleted."`
  - Confirm button: `"Delete tag"`.

### Tag page (`/app/tags/[tagId]`)

- **Header:** `<h1>#<Tag name></h1>`, right-aligned `…` menu (`Rename tag`, `Delete tag`).
- **Task list:** shows all non-trashed tasks (from every list) carrying this tag, **newest tasks first**, keyset-paginated. Completed tasks are included, struck through; subtasks have a `"Subtask"` label.
- Each task row shows completion checkbox, title (opens Task Detail), **list badge** (showing which list the task belongs to, e.g. `Work`), priority pill (if set), and other tags. No drag handle on a tag page (tasks have per-list order, not per-tag order).
- **Empty state:** `"No tasks with #<name>."` + `"Add this tag from any task's details."`
- **Loading state (`<Suspense>`):** heading + skeleton rows.

---

## 9. Search (`/app/search`, T10)

### Layout & interaction

- **Header:** `<h1>Search</h1>` + prominent search `<form role="search">` with `<label htmlFor="search-input" className="sr-only">Search tasks and notes</label>`, `<input id="search-input" type="search" name="q" placeholder="Search tasks and notes…" autoFocus />`, clear button `×` when non-empty, and `"Search"` submit button.
- Submitting updates the URL (`/app/search?q=<encoded>`) so searches are bookmarkable and work with Back/Forward. Results also update `250ms` after typing stops, with `history.replaceState` (as for `?task=`: no extra request for the page), so that typing does not fill the Back history; `Enter` or `"Search"` searches at once.
- **Validation error** (> 500 chars after trim): do not search; show inline `role="alert"` `"Search must be at most 500 characters."` and keep what the user typed.
- **Results list:** keyset-paginated, showing open tasks, completed tasks, and subtasks across every non-trashed list, **title matches before notes matches**, then newest first.
- Each result row displays:
  - Completion checkbox (completed tasks styled with struck-through `--ink-secondary` title).
  - Title (opens Task Detail). If the result is a subtask, show a subtle `"Subtask"` label or parent title hint.
  - Context line: list name badge + priority pill (if set) + `"Matched in notes"` subtle label when the match came from notes (optional, no unsafe HTML injection—plain text only).
- **States:**
  - **Initial (empty query):** `"Type a word or phrase to search across all your lists and notes."`
  - **Searching / loading:** mounted `role="status"` announces `"Searching…"` + 4 skeleton rows.
  - **Results found:** mounted `role="status"` announces `"Showing results for “<query>”."`
  - **No results (including punctuation-only queries that leave no searchable words):** `"No tasks match “<query>”."` + `"Try fewer words or the start of a word."`
  - **Error:** `role="alert"` `"Could not search right now. Please try again."`

---

## 10. Board view (on `/app` and `/app/lists/[listId]`, T11)

### View toggle

- In the list header bar (right side), segmented toggle (`role="group" aria-label="View"`):
  - `List` (`aria-pressed={view === "list"}`)
  - `Board` (`aria-pressed={view === "board"}`)
- Clicking switches view immediately (optimistic) and persists `lists.view` on the server so reloading remembers the choice.

### Board layout

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Work                                              [ List | ● Board ] […] │
├──────────────────────────────────────────────────────────────────────────┤
│ ┌───────────────┐  ┌───────────────┐  ┌───────────────┐  ┌─────────────┐ │
│ │ No column   3 │  │ Doing     2 … │  │ Waiting   1 … │  │ + Add column│ │
│ ├───────────────┤  ├───────────────┤  ├───────────────┤  └─────────────┘ │
│ │ ┌───────────┐ │  │ ┌───────────┐ │  │ ┌───────────┐ │                  │
│ │ │ [ ] Task A│ │  │ │ [ ] Task D│ │  │ │ [ ] Task F│ │                  │
│ │ │    [High] │ │  │ │ 1/3 [Med] │ │  │ │           │ │                  │
│ │ └───────────┘ │  │ └───────────┘ │  │ └───────────┘ │                  │
│ │ ┌───────────┐ │  │               │  │               │                  │
│ │ │ [ ] Task B│ │  │ [+ Add task]  │  │ [+ Add task]  │                  │
│ │ └───────────┘ │  └───────────────┘  └───────────────┘                  │
│ │ [+ Add task]  │                                                        │
│ └───────────────┘                                                        │
└──────────────────────────────────────────────────────────────────────────┘
```

- **Horizontal scroll track:** `flex gap-4 overflow-x-auto pb-4 flex-1 items-start`. On mobile (`< 640px`), add `snap-x snap-mandatory` with each column `w-[min(85vw,300px)] shrink-0 snap-start`; on desktop, fixed `w-72 shrink-0` (`288px`).
- **As built (T11):** all columns share one scrolling area, in both directions, because the drag library does not support one inside another. The column's name and `"+ Add task"` stay in view. Cards have one height, and a title shows at most 2 lines.
- **First column — `"No column"`:** always present first, holds tasks with `column_id === null`. Cannot be renamed, reordered, or deleted (no `…` menu).
- **User columns:** each shows column name (`<h2>`), open task count, and `…` menu (`Rename column`, `Move left`, `Move right`, `Delete column`).
  - **Delete column confirmation dialog:** `"Delete column “<name>”? Its tasks will be kept and moved to No column."`
- **`+ Add column` button** at the right end of the board: opens inline input (`placeholder="Column name"`, `Enter` saves, `Escape` cancels; validation error `"Name must be between 1 and 100 characters."`).
- **Board card:** rounded-lg card (`bg-(--surface-card) border border-(--border-hairline) p-3 shadow-xs`), containing drag handle, completion checkbox, title (opens Task Detail), optional subtask count (`1/3`), priority pill, and tag pills.
- **Long columns:** each column loads its own pages and is virtualised, and counts come from the server. Otherwise a column whose tasks are all on a later page would look empty. All columns together stay within 200 task rows.
- **Quick add inside a column:** `"+ Add task"` button at the bottom of each column opens a compact inline input (`Enter` creates the task at the **end** of that column, next to the input, and keeps focus for another; `Escape` closes).
- **Dragging cards (mouse, touch, keyboard):**
  - Moving a card within a column or into another column saves `column_id` and `position` in one optimistic action (atomic on server; rolls back to original column & position with `role="alert"` `"Could not move <title>. Returned to its previous position."` on failure).
  - Keyboard drag: Space to lift, `ArrowUp`/`ArrowDown` within column, `ArrowLeft`/`ArrowRight` across columns, Space/Enter to drop, Escape to cancel.
  - Row/card `…` menu also provides `Move up`, `Move down`, `Move to column…`, and `Move to list…`.
  - Screen-reader announcement on column change: `"<title> moved to <column name>, position <n> of <total>."`
- **Completed tasks on board:** accessible via the same collapsible `"Completed (<count>)"` toggle below/above the board track (not mixed into open columns).

---

## 11. Copy reference (Phase 2)

| Area | Element | Copy |
|---|---|---|
| Sidebar | Primary links | `Inbox`, `Search`, `Trash`, `Settings`, `Sign out` |
| Sidebar | Section headings & add buttons | `Lists` (`+ List`, `+ Folder`), `Tags` (`+ Tag`) |
| Validation | List / folder / column name | `Name must be between 1 and 100 characters.` |
| Validation | Task / subtask title | `Title must be between 1 and 500 characters.` |
| Validation | Task notes | `Notes must be at most 20,000 characters.` |
| Validation | Search | `Search must be at most 500 characters.` |
| Validation | Tag name length / duplicate | `Tag name must be between 1 and 50 characters.` / `A tag with that name already exists.` |
| List view | Quick add placeholder | `Add a task… Press Enter to save` |
| List view | Empty states | `No tasks yet.` / `All caught up.` |
| List view | Completed header | `Completed (<count>)` |
| Detail | Priority options | `None`, `Low`, `Medium`, `High` |
| Detail | Notes placeholder | `Add notes…` |
| Detail | Subtask quick add | `Add a subtask…` |
| Drag | Rollback error | `Could not move <title>. Returned to its previous position.` |
| Undo toast | Task / list soft delete | `Moved “<title>” to Trash.` / `Moved list “<name>” to Trash.` + `Undo` |
| Trash | Empty / subtitle | `Trash is empty.` / `Deleted tasks and lists stay here until you restore them or delete them for good.` |
| Trash | Permanent delete / Empty | `Delete for good` / `Empty trash` — both state `This cannot be undone.` |
| Search | Empty / no results | `Type a word or phrase to search across all your lists and notes.` / `No tasks match “<query>”.` |
| Board | Unassigned column / add column | `No column` / `Add column` |
| Generic | Unexpected save failure | `Could not save change. Please try again.` |

---

## 12. Accessibility checklist (verified in T5–T12 reviews)

- [ ] **Single `<main>` & heading order:** `src/app/app/layout.tsx` owns `<main id="main-content" tabIndex={-1}>`. Every page has one `<h1>`; board column titles use `<h2>`.
- [ ] **Keyboard-only coverage:** Every list, folder, task, subtask, tag, search, trash, and board action (including reordering and moving between columns) works without a mouse.
- [ ] **Focus management:** Modal dialogs and mobile drawers trap focus, default confirmation focus to `Cancel`, close on `Escape`, and restore focus to their trigger. Busy buttons use `aria-disabled="true"` + `aria-busy="true"` instead of `disabled`.
- [ ] **Contrast & colour independence:** All text ≥ 4.5:1 and all control borders/focus rings/badges ≥ 3:1 in both light and dark modes. Priority and error states always include text or labels, never colour alone.
- [ ] **Live regions:** Mounted `role="status"` regions for saves, restores, search status, and Undo toast; `role="alert"` for errors and drag rollbacks; explicit lift/move/drop/cancel announcements for drag-and-drop.
- [ ] **360px & reduced motion:** Zero horizontal page overflow at `360px` (only the board track scrolls horizontally); all animations respect `prefers-reduced-motion`.

---

## 13. Task rollout map

| Task | UI pieces implemented from this doc |
|---|---|
| **T5** | Tokens in `globals.css`, responsive shell + sidebar drawer, Inbox & list routes, create/rename/reorder/delete folder, create/rename/reorder/move list, Settings inside new shell. |
| **T6** | Quick add, virtualised list (`≤ 200` DOM rows), keyset paging, complete/reopen, Completed section, Task Detail pane (title, notes, priority, move to list, subtasks), optimistic rollback, and the counts: open tasks per list in the sidebar, completed tasks per list, subtask progress on a row. |
| **T7** | Drag-and-drop handles, lift/drop states, keyboard drag + screen-reader announcements, `Move up` / `Move down` menu items. |
| **T8** | Delete task/list buttons, floating Undo toast, `/app/trash` route + sidebar link, Restore, Delete for good & Empty trash confirmation dialogs. |
| **T9** | Sidebar Tags section, tag CRUD + delete confirmation, tag picker in Task Detail, tag pills on rows, `/app/tags/[tagId]` route. |
| **T10** | Sidebar Search link, `/app/search` route, search form, results list, empty/error states. |
| **T11** | `List` / `Board` toggle, board track, `No column` + custom columns CRUD, card drag between columns, column selector in Task Detail. |
