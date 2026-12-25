# src/app/app/repeats: the Repeat dialog, and questions about repeating tasks

Lets a task repeat, and changes or removes its rule. Nothing is saved before "Save".

## Where to start
- `use-repeat-dialog.tsx`: "Repeat…" and "Skip this one" for the menus of a page. `canRepeat` says for which tasks.
- `repeat-dialog.tsx` has the dialog, `repeat-form.tsx` its fields.
- `draft.ts`: a rule into fields and back, pure. `preview.ts`: the next dates, worked out by the functions that the server uses.
- `change-question.tsx`: "Only this one" or "This and all later ones", inside the date picker. `new-repeat.tsx` is its second step, and `new-day.ts` works out
  the rule for it, pure.
- `use-delete-dialog.tsx`: "Delete…" with its choices.
- `repeat-field.tsx`: the same in the task detail. `repeat-text.ts`: the rule in a sentence.

## Traps
- A task repeats from its due date, so it needs one. Subtasks and completed tasks cannot repeat.
- A rule that the fields cannot show stays as it is, as the choice `stored`.
- The preview cannot know every date that was completed. Only the server does.
- A dialog can be open while its date becomes the current one, or is done elsewhere. `occurrenceNow` gives it as it is now: ask that before you save.
- Changing the later occurrences can make a new task (`onSplit`), whose id then has to be opened.
- The changes themselves are in `../tasks/actions/use-repeat-changes.ts`. The design is in `docs/specs/004-time/ui.md`, part C.
