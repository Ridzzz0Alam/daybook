# src/modules/tasks: tasks, subtasks, dates, repeats, search

The core of the app. The browser runs the same `domain/` functions as the server, so a change on screen is what the server will store.

## Where to start
- `domain/tasks.ts`: what a task is. `domain/schedule.ts`: its dates (ADR 0013). `domain/repeats.ts`: its occurrences (ADR 0014).
- `domain/calendar.ts`: which day has which task, for every view. `domain/phrases/`: dates typed in a title.
- `service/tasks.ts`: add, edit, complete, move. `service/task-pages.ts`: pages of lists. `service/schedule.ts` and `undo-schedule.ts`: dates and "Undo".
- `service/repeats.ts`: complete and skip. `service/change-repeats.ts`: "Only this one" and "This and all later ones".
- `service/in-transaction.ts`: for `trash` and `sync`, which open the transaction (ADR 0012). `service/sync.ts` and `sync-actions.ts`: only for `sync`.

## Traps
- A due date is either a day (`dueDate`) or an instant with a zone (`dueAt`, `timeZone`), never both.
- An occurrence is named by its original date, not by the date it was moved to.
- The next page starts after a row, never at a number of rows to skip.
- The server actions never get a position key, only "before" or "after" a neighbour (ADR 0010). In sync, the app makes the key (ADR 0003).
- Typed dates and calendar rules have shared cases in `contracts/test-vectors/`. Changing what they mean changes the contract.
