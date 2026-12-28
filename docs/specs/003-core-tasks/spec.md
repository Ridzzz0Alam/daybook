# 003: Core tasks, spec

- **Status:** approved by the human, 2026-12-22; closed by the human on 2026-12-28
- **Phase:** 2, Core tasks

## Problem

Signed in, Daybook is empty: there is nowhere to write down a task. The user needs to capture tasks quickly, group
them in a way that fits how they think, put them in the order they want, and find them again later. This must stay
fast after years of use, and a wrong click must not lose work.

## User stories

- As a user, I want to add a task by typing its title and pressing Enter, so that capturing it takes seconds.
- As a user, I want lists, and folders for my lists, so that work, home and projects stay apart.
- As a user, I want subtasks, notes and a priority on a task, so that everything about it is in one place.
- As a user, I want tags across lists, so that I can see related tasks together.
- As a user, I want to drag tasks into my own order, and see a list as a board when that suits the work.
- As a user, I want to search my tasks and notes, so that I can find something without knowing where I put it.
- As a user, I want deleted things to go to a trash, so that I can undo a mistake.
- As the developer, I want measured proof that the app stays fast with 10,000 tasks.

## Acceptance criteria

### Lists and folders

- [x] Every user has an Inbox, without setting it up. It cannot be renamed, deleted or put in a folder. Two tabs
      opened at once by a new user still give one Inbox.
- [x] The user can create, rename, reorder and delete lists. A list is in one folder or in none. A name is 1 to 100
      characters after trimming.
- [x] The user can create, rename, reorder and delete folders. Deleting a folder keeps its lists and moves them out
      of the folder.
- [x] Deleting a list moves it to the trash together with its tasks.

### Tasks

- [x] Typing a title and pressing Enter adds a task to the open list, and the field is ready for the next one. A title
      is 1 to 500 characters after trimming.
- [x] A task has a title, plain-text notes of up to 20,000 characters, and a priority of none, low, medium or
      high (default none). All can be edited, and are still there after a reload.
- [x] A task can be completed and reopened. Completed tasks leave the open tasks and appear in a "Completed" section,
      most recently completed first.
- [x] A task can be moved to another list. Its subtasks go with it.
- [x] An invalid value is rejected with a message, nothing is stored, and what the user typed is kept.

### Subtasks

- [x] A task can have subtasks, one level deep. A subtask has its own title, notes, priority and completed
      state, and its own order within its parent. A subtask cannot have subtasks.
- [x] Completing a task completes its open subtasks. Reopening it does not reopen them. Completing every subtask does
      not complete the task.

### Tags

- [x] The user can create, rename and delete tags, and put any number of them on a task. Names are 1 to 50 characters
      and unique per user, ignoring upper and lower case.
- [x] Opening a tag shows its tasks from every list, without tasks in the trash.
- [x] Deleting a tag, after a confirmation, removes it from its tasks and changes nothing else about them.

### Order

- [x] The user can drag a task to any position in its list, and the order is the same after a reload. The same move
      can be made with the keyboard only, and a screen reader announces it.
- [x] Moving one task writes one task row, whatever the size of the list.
- [x] 1,000 moves in a row into the same gap keep the correct order. Two tasks moved to the same place at the same
      moment are both kept, in an order that is the same on every load.
- [x] If a move cannot be saved, the task returns to where it was and a message says so.

### List view and board view

- [x] Every list can be shown as a list or as a board, and remembers the choice.
- [x] A board shows the list's own columns. The user can add, rename, reorder and delete columns. Tasks in no
      column appear in a first column, "No column". Deleting a column keeps its tasks and moves them there.
- [x] Dragging a card changes its column and its position in one step: both are saved, or neither is.
- [x] Both views work from 360px wide, in light and dark mode, and with the keyboard only.

### Search

- [x] Search finds open and completed tasks, and subtasks, by words in the title or notes, in every list. Title
      matches come before notes matches. Tasks in the trash are not found.
- [x] The beginning of a word is enough ("inv" finds "invoice"), and upper and lower case and accents do not
      matter ("cafe" finds "Café").
- [x] Quotes, operators and other punctuation in the search never cause an error.

### Trash

- [x] Deleting a task moves it and its subtasks to the trash, with an "Undo" offered straight away.
- [x] The trash shows deleted tasks and lists, most recently deleted first. Anything in it can be restored, with what
      was deleted together with it, to where it was. A task whose list is itself deleted is restored to the Inbox.
- [x] Restoring a list does not bring back tasks that were deleted separately before it.
- [x] A subtask restored while its parent is in the trash or gone becomes an ordinary task. Deleting a task or list for
      good leaves items that were deleted separately before it in the trash.
- [x] The user can delete one item for good or empty the trash, each after a confirmation that says it cannot be
      undone. Nothing leaves the trash by itself.

### Speed with 10,000 tasks

Measured with a seed script: one user with 10,000 tasks, 5,000 of them in one list, next to a second user with as many.

- [x] Long lists load in pages. Scrolling to the end shows every task once, also when tasks are added, moved or
      completed in the same tab meanwhile. Changes from another tab may need a reload.
- [x] `EXPLAIN ANALYZE` shows an index scan for the queries behind a list page, a tag page, search and the trash. None
      reads the whole task table, except a search whose words match most tasks, where that is the faster plan. Every
      one, that search included, runs in under 50 ms in the database. The plans are recorded in the repo.
- [x] The 5,000-task list never has more than 200 task rows in the page, and dragging in it stays smooth: no frame
      longer than 50 ms on the developer's laptop, in a production build. (Met, with two exceptions that the human accepted on
      2026-12-28: `speed.md`, "Frames while dragging".)

### Isolation and consistency

- [x] Every service function that touches lists, folders, columns, tasks or tags takes `userId` and has a case in the
      two-user isolation test.
- [x] Using another user's list, folder, column, parent task or tag id is answered exactly like an id that does not
      exist, and stores nothing.
- [x] A change that touches several rows (deleting a list, moving a task with subtasks, restoring) is saved
      completely or not at all. A test forces a failure halfway and finds nothing changed.

## Out of scope

- Due dates, all-day tasks, repeating tasks, calendar views and typing dates in the title (Phase 3).
- Working offline, sync between devices and the change log (Phase 4). Another open tab shows changes after a reload.
- Emptying the trash automatically: it needs the scheduler (Phase 5).
- Reminders (Phase 5), Eisenhower matrix (Phase 6), public API (Phase 7), shared lists (Phase 9).
- File attachments, formatted (Markdown) notes, saved filters, task templates, bulk edit, and import from other apps.
- Separate checklist items inside a task: subtasks cover them. ARCHITECTURE.md lists both; the plan corrects it.

## Open questions

- None. Decided by the human on 2026-12-22: board columns are made by the user for each list; subtasks are one level
  deep; notes are plain text; search is language-neutral, on word beginnings; the trash keeps things until the user
  empties it (automatic clean-up in Phase 5); Phase 2 is one spec, with lists and tasks usable on production first;
  the speed targets are 50 ms per query, 200 task rows in the page and 50 ms per frame.
