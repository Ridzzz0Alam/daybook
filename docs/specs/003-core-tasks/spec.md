# 003: Core tasks, spec

- **Status:** draft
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

Criteria marked **(Qn)** depend on an open question below and are written with the recommended answer.

### Lists and folders

- [ ] Every user has an Inbox, without setting it up. It cannot be renamed, deleted or put in a folder. Two tabs
      opened at once by a new user still give one Inbox.
- [ ] The user can create, rename, reorder and delete lists. A list is in one folder or in none. A name is 1 to 100
      characters after trimming.
- [ ] The user can create, rename, reorder and delete folders. Deleting a folder keeps its lists and moves them out
      of the folder.
- [ ] Deleting a list moves it to the trash together with its tasks.

### Tasks

- [ ] Typing a title and pressing Enter adds a task to the open list, and the field is ready for the next one. A title
      is 1 to 500 characters after trimming.
- [ ] A task has a title, plain-text notes of up to 20,000 characters **(Q3)**, and a priority of none, low, medium or
      high (default none). All can be edited, and are still there after a reload.
- [ ] A task can be completed and reopened. Completed tasks leave the open tasks and appear in a "Completed" section,
      most recently completed first.
- [ ] A task can be moved to another list. Its subtasks go with it.
- [ ] An invalid value is rejected with a message, nothing is stored, and what the user typed is kept.

### Subtasks

- [ ] A task can have subtasks, one level deep **(Q2)**. A subtask has its own title, notes, priority and completed
      state, and its own order within its parent. A subtask cannot have subtasks.
- [ ] Completing a task completes its open subtasks. Reopening it does not reopen them. Completing every subtask does
      not complete the task.

### Tags

- [ ] The user can create, rename and delete tags, and put any number of them on a task. Names are 1 to 50 characters
      and unique per user, ignoring upper and lower case.
- [ ] Opening a tag shows its tasks from every list, without tasks in the trash.
- [ ] Deleting a tag, after a confirmation, removes it from its tasks and changes nothing else about them.

### Order

- [ ] The user can drag a task to any position in its list, and the order is the same after a reload. The same move
      can be made with the keyboard only, and a screen reader announces it.
- [ ] Moving one task writes one task row, whatever the size of the list.
- [ ] 1,000 moves in a row into the same gap keep the correct order. Two tasks moved to the same place at the same
      moment are both kept, in an order that is the same on every load.
- [ ] If a move cannot be saved, the task returns to where it was and a message says so.

### List view and board view

- [ ] Every list can be shown as a list or as a board, and remembers the choice.
- [ ] A board shows the list's own columns **(Q1)**. The user can add, rename, reorder and delete columns. Tasks in no
      column appear in a first column, "No column". Deleting a column keeps its tasks and moves them there.
- [ ] Dragging a card changes its column and its position in one step: both are saved, or neither is.
- [ ] Both views work from 360px wide, in light and dark mode, and with the keyboard only.

### Search

- [ ] Search finds open and completed tasks, and subtasks, by words in the title or notes, in every list. Title
      matches come before notes matches. Tasks in the trash are not found.
- [ ] The beginning of a word is enough ("inv" finds "invoice"), and upper and lower case and accents do not
      matter ("cafe" finds "Café") **(Q4)**.
- [ ] Quotes, operators and other punctuation in the search never cause an error.

### Trash

- [ ] Deleting a task moves it and its subtasks to the trash, with an "Undo" offered straight away.
- [ ] The trash shows deleted tasks and lists, most recently deleted first. Anything in it can be restored, with what
      was deleted together with it, to where it was. A task whose list is itself deleted is restored to the Inbox.
- [ ] Restoring a list does not bring back tasks that were deleted separately before it.
- [ ] The user can delete one item for good or empty the trash, each after a confirmation that says it cannot be
      undone. Nothing leaves the trash by itself **(Q5)**.

### Speed with 10,000 tasks

Measured with a seed script: one user with 10,000 tasks, 5,000 of them in one list, next to a second user with as many.

- [ ] Long lists load in pages. Scrolling to the end shows every task once, also when tasks are added, moved or
      completed meanwhile.
- [ ] `EXPLAIN ANALYZE` shows an index scan for the queries behind a list page, a tag page, search and the trash. None
      reads the whole task table, and each runs in under 50 ms in the database. The plans are recorded in the repo.
- [ ] The 5,000-task list never has more than 200 task rows in the page, and dragging in it stays smooth: no frame
      longer than 50 ms on the developer's laptop, in a production build.

### Isolation and consistency

- [ ] Every service function that touches lists, folders, columns, tasks or tags takes `userId` and has a case in the
      two-user isolation test.
- [ ] Using another user's list, folder, column, parent task or tag id is answered exactly like an id that does not
      exist, and stores nothing.
- [ ] A change that touches several rows (deleting a list, moving a task with subtasks, restoring) is saved
      completely or not at all. A test forces a failure halfway and finds nothing changed.

## Out of scope

- Due dates, all-day tasks, repeating tasks, calendar views and typing dates in the title (Phase 3).
- Working offline, sync between devices and the change log (Phase 4). Another open tab shows changes after a reload.
- Emptying the trash automatically: it needs the scheduler (Phase 5).
- Reminders (Phase 5), Eisenhower matrix (Phase 6), public API (Phase 7), shared lists (Phase 9).
- File attachments, formatted (Markdown) notes, saved filters, task templates, bulk edit, and import from other apps.
- Separate checklist items inside a task: subtasks cover them. ARCHITECTURE.md lists both; the plan corrects it.

## Open questions

For the human to answer before planning. The recommendation comes first in each.

1. **Q1, what are the board's columns?** Recommended: columns the user makes for each list ("Ideas", "Doing",
   "Waiting"), since each project has its own steps. It costs one more table. The alternative is fixed To do, Doing,
   Done columns: simpler, but every list gets the same board.
2. **Q2, how deep do subtasks go?** Recommended: one level. Deeper nesting makes ordering, dragging, completing and
   later sync harder. Allowing it later is possible without changing stored tasks.
3. **Q3, are notes plain text?** Recommended: yes for now. Markdown can be added later on top of the same stored text.
4. **Q4, which languages will you write tasks in?** Recommended: language-neutral search on word beginnings. It works
   the same in every language but does not know that "ran" and "run" are related. If you only write English, English
   word forms can be matched instead.
5. **Q5, may the trash keep things until you empty it?** Recommended: yes, until Phase 5 adds the planned 30-day
   clean-up.
6. **Q6, one spec or two?** Recommended: keep one spec, and order the tasks so that lists and tasks can be used on
   production first, then order and trash, then tags, search and boards. Two specs would mean smaller plans to
   approve, but the second would change tables the first had just created.
7. **Q7, are the speed targets right?** 50 ms per query, 200 rows in the page and 50 ms per frame are proposals, chosen
   to make "smooth" testable.
