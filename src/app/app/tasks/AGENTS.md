# src/app/app/tasks: tasks in the browser

One `TaskStore` in the layout has every task that the browser knows. Pages pick their tasks from it, so all of them agree.

- `store/`: the store, what the server sends into it, and the changes as pure functions. Start with `task-store.ts` and `task-state.ts`.
- `actions/`: the server actions, and the hooks that send changes: `use-task-changes.ts`, and `use-repeat-changes.ts` for repeating tasks.
- `rows/`: the page of a list, its rows, "Add a task" and dragging.
- `detail/`: the open task. `use-open-task.ts` has it in the address, and says where the focus goes when a row leaves.
- Here: what several of them share. `use-task-page.tsx` is for pages with tasks from many lists (tags, search, calendar).

## Traps
- The screen shows the changes that are still being saved on top of what the server confirmed. Undoing a failed change means leaving it out, so a change
  must be a pure function.
- Changes are sent one at a time, and do not refresh the page.
- With the copy on the device (`showCopy`), the store shows that, reads nothing, and knows everything: `next` is `null` everywhere.
- While something is being saved, nothing is read into the store.
- Lists know only that a task repeats, not its rule. Use `knownRepeat`; `undefined` means "not known", `null` "does not repeat".
- Only the rows in view are in the document. A dragged row is a copy.
- Later occurrences are never in the store. They are made while the calendar draws.
