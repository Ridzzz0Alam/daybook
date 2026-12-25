# src/app/app: the signed-in pages

Everything under the address `/app`. Only UI: rules belong in `src/modules/`.

| Folder | What |
|---|---|
| `shell/` | the frame, the sidebar and parts for every page |
| `tasks/` | the task store, rows, the task detail |
| `lists/`, `board/` | the page of a list, as a list and as a board |
| `calendar/` | agenda, month, week, three days, day |
| `dates/`, `repeats/` | the date picker and dates as text; the Repeat dialog |
| `tags/`, `search/`, `trash/`, `settings/` | one page each |

## Traps
- The query of the address is never on the server: use `useAddressQuery` (`shell/address-provider.tsx`), not `useSearchParams` or `searchParams`.
  Change it with `changeAddress` (`tasks/address.ts`).
- "Now", the zone and the first day of the week come from `useDates()`, never from `new Date()` or the browser's zone.
- Each page and each server action calls `requireSession()` itself. `src/proxy.ts` only looks whether there is a cookie.
- Reading the session or headers needs a `<Suspense>` around it (Cache Components).
- Next.js keeps earlier pages hidden in the document. Effects stop there, state stays, and a test can find a text twice.
- Colours are the semantic tokens of `globals.css`. Each screen has a design in `docs/specs/*/ui.md`.
