# src/modules/recurrence: rules for repeating

Pure functions: no database, no clock, no user. Dates are `LocalDate` text (`2027-03-05`), without a time or a zone. ADR 0014.

## Where to start
- `domain/rule.ts`: the type `RepeatRule`, and the limits.
- `domain/rule-text.ts`: `parseRule` and `writeRule`, to and from RFC 5545 text.
- `domain/occurrences.ts`: the dates of a rule: next, first, in a range, counted. `periods.ts` is its inside.
- `domain/rule-words.ts`: the rule in English.

## Traps
- What happens to a *task* that repeats (completing, skipping, moving) is not here but in `src/modules/tasks/domain/`.
- `rrule-temporal` is for tests only, as a second opinion. ESLint refuses it elsewhere.
- `shared-cases.test.ts` runs `contracts/test-vectors/recurrence/`. If one of these fails, the code is wrong, not the case.
- Nothing goes on after `LAST_DATE`, the end of 2099.
