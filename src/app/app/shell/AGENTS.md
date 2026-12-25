# src/app/app/shell: the frame and shared parts

The sidebar and its forms, and small parts that every page uses. Look here before you write a new button, dialog or menu.

## Where to start
- `app-shell.tsx`: the frame. `lists-section.tsx` and `use-changes.ts`: lists and folders in the sidebar.
- `modal.tsx`, `dialog.tsx` (a question with "Cancel"), `action-menu.tsx`, `segmented.tsx`, `name-form.tsx`.
- `styles.ts`: classes for buttons, rows and the focus ring.
- `undo.tsx`: the message with "Undo". `address-provider.tsx`: the query of the address.
- `keep-focus.ts` and `use-lost-focus.ts`: where the focus goes when what had it leaves.

## Traps
- Dialogs and menus are the browser's own `<dialog>` and popover. They handle Escape and give the focus back, so do not write that again.
- The sidebar is beside the page from 1024px (`WIDE`) and a drawer below. What is covered must be `inert` (`useCover`).
- `useMedia` gives the server's answer on the first render. Prefer CSS where it is enough.
- Things to press are at least 44px high on small screens (`h-11`).
