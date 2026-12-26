# 005: Offline and sync, UI design

- **Status:** written by Claude Code, approved by the human, 2026-12-25
- **Spec:** ./spec.md

Only what is new. Colours, buttons, dialogs and focus are those of `003-core-tasks/ui.md` and `src/app/globals.css`; no new colours. No state is shown by colour alone.

## 1. The status

**When all is saved, there is nothing to see.** Otherwise one status, the first of these that is true:

| State | Words | Icon | Colour |
|---|---|---|---|
| Something could not be saved | "1 problem", "2 problems" | triangle with "!" | `danger-ink` on `danger-bg` |
| The session ended | "Sign in to save" | key | `danger-ink` on `danger-bg` |
| The page is too old for the server | "Update needed" | arrow in a circle | `danger-ink` on `danger-bg` |
| No connection, nothing waits | "Offline" | cloud with a line through it | `ink-secondary` |
| No connection, changes wait | "Offline · 3 waiting" | the same | `ink-secondary` |
| Connection, changes wait for more than 5 seconds | "Saving 3…" | arrow up | `ink-secondary` |

It is a button that opens the panel in section 2. In normal use a change is saved within 5 seconds, so nothing flickers.

```
From 1024px, in the sidebar, above "Trash":     Below, in the bar at the top, before the search button:

┌──────────────────────┐                        ┌─────────────────────────────────────────┐
│ ...                  │                        │ [≡]  Inbox        (☁ 3 waiting)    [⌕]  │
│──────────────────────│                        └─────────────────────────────────────────┘
│ ☁ Offline · 3 waiting│
│   Trash              │                        On small screens the words are shorter: "Offline", "3 waiting",
│   Settings           │                        "Saving 3…", "2 problems", "Sign in". The name of the page is
│   Sign out           │                        cut off first. The button is 44px high.
└──────────────────────┘
```

**Screen reader:** the button is called "Sync status: offline, 3 changes waiting". These are announced politely, once each: "You are offline. Changes are kept on this
device." and "Back online. All changes are saved." A growing number of waiting changes is not announced. A problem is announced politely too, so it does not interrupt:
"Could not save a change to “Buy milk”."

## 2. The panel "Sync"

The usual dialog, full width at 360px. It closes with Escape and gives the focus back to the status. If the status is gone by then, the focus goes to the page.

```
┌ Sync ───────────────────────────── ✕ ┐
│ You are offline.                      │
│ 3 changes are kept on this device and │
│ will be saved when you are back.      │
│                                       │
│ 1 problem                             │
│ ┌───────────────────────────────────┐ │
│ │ Buy milk                          │ │
│ │ Not saved: the task was deleted   │ │
│ │ for good on another device.       │ │
│ │ Your text: “2 litres, oat”        │ │
│ │ [Copy text]  [Dismiss]            │ │
│ └───────────────────────────────────┘ │
│                                       │
│ Last updated today, 14:05  [Try now]  │
└───────────────────────────────────────┘
```

| First line | When |
|---|---|
| "You are offline." | no connection |
| "Saving 3 changes…" | connection, changes wait |
| "Daybook cannot be reached. It tries again by itself." | there is a connection, but no answer |
| "You were signed out. Sign in as the same user to save 3 changes." with "Sign in" | session ended |
| "Daybook needs an update to go on saving. Your changes are kept." with "Update now" | the page is too old for the server |
| "All changes are saved." | everything arrived while the panel was open |

- "Try now" is not there while offline. "Last updated" uses the user's time zone and the date words of the rest of the app.
- Problems, newest first, with the title of what they are about:

| Reason | Text after "Not saved:" |
|---|---|
| deleted for good | "it was deleted for good on another device." |
| the occurrence is over, or the rule changed | "the repeat was changed on another device." |
| name of a tag is taken | "there is already a tag with this name." |
| anything else | "Daybook could not accept this change." |

- "Your text" is there if the user had typed one. "Copy text" says "Copied" for two seconds, also to a screen reader. After "Dismiss" the focus goes to the next problem, or to the
  heading of the panel.

## 3. An earlier version of notes

In the task detail, under the notes, on every device until dismissed:

```
Notes
┌───────────────────────────────────────┐
│ Oat milk, 2 litres. Also bread.       │
└───────────────────────────────────────┘
┌───────────────────────────────────────┐
│ ⓘ These notes were also changed on    │
│   another device at the same time.    │
│   Other text, from today, 13:40:      │
│   ┌─────────────────────────────────┐ │
│   │ Milk, 1 litre, and eggs         │ │
│   └─────────────────────────────────┘ │
│ [Copy text] [Add to notes] [Dismiss]  │
└───────────────────────────────────────┘
```

- `border-control` around it, `surface-canvas` inside. The text keeps its line breaks, shows six lines, and then "Show all".
- "Add to notes" puts the text after the notes, with an empty line between, and takes the box away. "Undo" brings both back.
- "Dismiss" also offers "Undo", because the text is gone after that.
- Several versions are several boxes, newest first. The box is a region called "Other version of the notes". It is announced politely if it appears while the task is open.
- In lists nothing is shown: the task is not wrong, and the box waits.

## 4. What needs a connection

Settings, "Delete for good" and "Empty trash", while offline:

- The buttons stay in their place and can have the focus, with `aria-disabled` and in `ink-secondary`. Under them, and read with them: "Needs a connection."
- Settings show their values and can be read. "Save" is as above.
- If the connection goes while one of these is running: "Could not reach Daybook. Nothing was deleted." or "… Nothing was changed.", and the button works again.

**A completed date of a repeating task that is not saved yet** (added on 2026-12-26 with the human's yes): only the server gives it its id, so until then it can
only be read. Its box and its "…" menu are disabled, and its detail says "You can change this once it is saved." above the disabled fields. "Undo" works.

## 5. Signing out

| State | What happens |
|---|---|
| Nothing waits | as now, and the copy on the device is deleted |
| Changes wait, with a connection | they are sent first: "Saving 3 changes…" on the button. Then as above |
| Changes wait and cannot be sent | a dialog: **"3 changes are not saved yet"**, "They are only on this device. If you sign out now, they are lost.", with "Cancel" (has the focus) and "Sign out and lose them" (`danger-solid`) |
| Offline, nothing waits | the button is as in section 4 |
| Offline, changes wait | the button is as in section 4, so nothing is lost by mistake |

**If the session ended and another user signs in:** they see only their own tasks, and not that changes of someone else are waiting. Those are kept, and are sent when the
first user signs in on this device again.

## 6. Opening Daybook

- **With a copy, offline:** the frame of the app at once, then the tasks. No message but the status.
- **First visit:** as now. The copy is loaded in the background without a word. Until it is there, going offline says in the panel: "Not all tasks are on this device yet."
- **Offline without a copy** (never signed in here, or signed out): a page in the style of the sign-in page. "Daybook" · "You are offline" · "Connect to the internet and sign in to
  use Daybook on this device." with "Try again".
- **Offline at the address of a list, tag or task that is not in the copy:** the page "not found" as now, with "It may be new. Try again when you are online."

## 7. As an installed app

- Name "Daybook", opens at `/app`, in its own window without the bar of the browser. Colour of the system bar: `surface-card`, light and dark.
- Icon: a white sheet with one folded corner and three lines, the first line with a tick, on `#18181b`. In 192 and 512 pixels, one of them with space around it for round icons, and
  180 pixels for iOS. It must be recognisable at 32 pixels, where it has two lines.
- The browser offers to install it. We add no banner. Settings get a short text, "Install Daybook", with the steps for iOS, where the browser does not offer it, and there the reason: "Safari
  deletes data of websites that you do not visit for a week. An installed app keeps it."

## 8. Checks

- 360px, 768px and 1280px, light and dark, text at 200%: nothing is cut off but the name of the page.
- Keyboard only: the status, the panel, a problem, an earlier version, signing out with waiting changes.
- Contrast, calculated from the values in `globals.css`, is above 4.5:1 in light and dark for `danger-ink` on `danger-bg`, and `ink-secondary` on `surface-card`, `surface-sidebar` and `surface-canvas`.
