# src/app/app/calendar: the calendar

`calendar-view.tsx` puts everything together. The view and the date are in the address (`use-calendar-address.ts`, `address.ts`);
`use-calendar.ts` reads the days into the task store, and `use-shown-tasks.ts` picks the tasks of a view from there.

- `agenda/`: days as a list.
- `month/`: the month and the list of one day. `month-slots.ts`: the bars of a week and "+N more".
- `days/`: day, three days and week. `day-hours.ts`: the minutes and column of a task. `columns.ts`: what days beside each other share.
- `drag/`: dragging. `move.ts`: from pointer to dates, pure. `places.ts`: what is under the pointer. `use-drop.tsx`: saving, or the question for a repeating task.
- `timeline/`: four weeks across. `timeline.ts`: lists, rows and bars, pure. Tasks are not dragged here.
- `shared/`: parts that more than one view uses.
- Here: the frame, the toolbar and the texts (`calendar-text.ts`).

## Traps
- Which day has which task is decided in `src/modules/tasks/domain/calendar.ts` only, for every view.
- A minute is one pixel, counted from the first instant of the day. Days can have 23 or 25 hours, or no midnight.
- A task can have several rows: over several days, and as later occurrences. Name them with `rowKey`, not by the id.
- Arrow keys show the new day at once; the address follows 150 ms after the last key and replaces the entry in the history. Buttons make a new entry.
- A new month shows at once and gets its tasks later. Other views keep the old days until the new ones are there.
- What takes a dragged task has `data-drop` and `data-day`, and every `[data-row]` inside of it can be dragged. A new view gets dragging with these alone.
- Follow a finger by `pointermove`. Browsers hold back the first `touchmove` events, for about one step of 15 minutes.
- The design is in `docs/specs/004-time/ui.md`, parts B and D.
