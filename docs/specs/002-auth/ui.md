# 002: Sign-in, sessions and user settings — UI design

- **Status:** reviewed by Claude Code, approved by the human on 2026-12-22
- **Spec:** [spec.md](./spec.md)
- **Plan:** [plan.md](./plan.md)
- **Tasks covered:** T6 (sign-in, sign-out and protected routes) and T7 (user settings and time zone detection)
- **Author:** Gemini Neon

## 1. Visual direction & Phase 1 foundation

Full design tokens arrive in Phase 2 (`docs/PLAN.md`). For Phase 1, keep the UI calm, quiet, and readable—like a
clean paper notebook—using Tailwind CSS v4 utilities and the `Geist` (`--font-geist-sans`) and `Geist Mono`
(`--font-geist-mono`) fonts already loaded in `src/app/layout.tsx`. The Google button alone uses `Google Sans` (section 3). Do not add an icon library or component
library; the only graphic is Google's own "G" mark as an inline SVG.

### Palette (light and dark via `prefers-color-scheme`)

Every text/background pair below meets WCAG AA (≥ 4.5:1). Control borders and focus rings meet ≥ 3:1. Hairline borders are decorative and need no minimum:

| Role | Light mode | Dark mode | Usage |
|---|---|---|---|
| Page canvas | `bg-zinc-50` (`#fafafa`) | `dark:bg-zinc-950` (`#09090b`) | Outer viewport background |
| Surface / card | `bg-white` (`#ffffff`) | `dark:bg-zinc-900` (`#18181b`) | Cards, top header, inputs |
| Primary ink | `text-zinc-950` (`#09090b`) | `dark:text-zinc-50` (`#fafafa`) | Headings, primary labels |
| Secondary ink | `text-zinc-600` (`#52525b`) | `dark:text-zinc-400` (`#a1a1aa`) | Subtitles, helper text |
| Hairline border | `border-zinc-200` (`#e4e4e7`) | `dark:border-zinc-800` (`#27272a`) | Card edges, header divider |
| Control border | `border-zinc-500` (`#71717a`) | `dark:border-zinc-500` (`#71717a`) | Inputs, selects, secondary buttons |
| Primary action | `bg-zinc-900 text-white hover:bg-zinc-800` | `dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200` | "Save settings" button |
| Focus ring | `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900` | `dark:focus-visible:outline-zinc-100` | All interactive elements |
| Error surface / ink | `bg-red-50 border-red-200 text-red-800` | `dark:bg-red-950/50 dark:border-red-900 dark:text-red-200` | Error banners and field errors |
| Success ink | `text-emerald-700` | `dark:text-emerald-400` | "Settings saved." status |

### Typography, spacing & layout

- **Font:** `font-sans` (`Geist`) on `body` (replace the scaffold's `Arial, Helvetica, sans-serif` fallback in `src/app/globals.css` with `var(--font-geist-sans), system-ui, sans-serif`).
- **Page `<title>` metadata:**
  - `/` → `Daybook` (description: `Personal task manager.`)
  - `/app` → `Daybook`
  - `/app/settings` → `Settings — Daybook`
- **Radii:** `rounded-xl` for cards, `rounded-lg` for buttons, inputs, and alert banners.
- **Touch targets:** minimum `h-11` (`44px`) for primary buttons, radio cards, and selects; minimum `h-10` (`40px`) for top-bar links and sign-out button.
- **Busy buttons:** while its request runs, a button gets `aria-disabled="true"` and `aria-busy="true"`, looks dimmed, and its handler ignores further clicks and submits. Do not use the `disabled` attribute: it drops keyboard focus to the page, and the user has to find the button again.
- **Responsive range:** works cleanly from `360px` mobile to `1280px+` desktop without horizontal scrolling.

---

## 2. Routes & navigation

Routes match `spec.md` unchanged:

| Route | Auth requirement | Purpose | Task |
|---|---|---|---|
| `/` | Signed out (server redirects to `/app` if `getSession()` is valid) | Signed-out landing with Google sign-in | T6 |
| `/app` | Signed in (`src/app/app/layout.tsx` calls `requireSession()`) | Minimal signed-in shell + Phase 1 workspace home | T6 |
| `/app/settings` | Signed in (inherits `/app` layout) | Time zone and week start preferences | T7 |

---

## 3. Screen 1: Signed-out landing (`/`, T6)

### Layout

Single centered column (`min-h-dvh flex items-center justify-center px-4 py-12 bg-zinc-50 dark:bg-zinc-950`) containing
one compact card (`w-full max-w-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 shadow-xs`).

```
┌──────────────────────────────────────────────┐
│                                              │
│          ┌────────────────────────┐          │
│          │ Daybook                │          │
│          │                        │          │
│          │ Your tasks, calendar,  │          │
│          │ and daily focus in one │          │
│          │ place.                 │          │
│          │                        │          │
│          │ [!] (error banner if   │          │
│          │     sign-in failed)    │          │
│          │                        │          │
│          │ ┌────────────────────┐ │          │
│          │ │ (G) Continue with  │ │          │
│          │ │     Google         │ │          │
│          │ └────────────────────┘ │          │
│          │                        │          │
│          │ Sign in with your      │          │
│          │ Google account. No     │          │
│          │ password to manage.    │          │
│          └────────────────────────┘          │
│                                              │
└──────────────────────────────────────────────┘
```

### Structure & copy

- **`<main>`** wraps the card.
- **`<h1>`**: `Daybook` (`text-2xl font-semibold tracking-tight`). Keeps the existing `e2e/home.spec.ts` check (`getByRole("heading", { level: 1 })`) passing.
- **Tagline (`<p>`)**: `Your tasks, calendar, and daily focus in one place.` (`mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400`).
- **Primary action**: `"Continue with Google"` button (`mt-6 w-full`).
- **Footnote (`<p>`)**: `Sign in with your Google account. No password to manage.` (`mt-4 text-xs leading-5 text-zinc-600 dark:text-zinc-400`).

### Google button branding rules

The button follows [Google's branding guidelines](https://developers.google.com/identity/branding-guidelines) (checked 2026-12-22):

- **Label:** `"Continue with Google"` (exact text from `spec.md`; never shorten to `"Google"` or use an icon-only button).
- **Icon:** the current "G" (the standard colour **gradient** version), copied from the download bundle on Google's guidelines page, as an inline `<svg aria-hidden="true" focusable="false">`. Do not draw it by hand or use the older flat four-colour "G": Google forbids self-made and outdated icons. Take the light and dark versions from the matching button files in the bundle, keep the aspect ratio, and never recolour, invert or tint it.
- **Font:** `Google Sans` Medium, `14px`/`20px`, for this button only. Load weight 500 with `next/font/google`, like Geist.
- **Surface & contrast:**
  - **Light mode:** `bg-[#ffffff] text-[#1f1f1f] border border-[#747775]` (hover: `hover:bg-[#f8f9fa]`, active: `active:bg-[#eeeeee]`).
  - **Dark mode:** `dark:bg-[#131314] dark:text-[#e3e3e3] dark:border-[#8e918f]` (hover: `dark:hover:bg-[#1f2022]`, active: `dark:active:bg-[#2a2b2e]`).
- **Dimensions & spacing:** `h-11` (`44px`), `px-3` (`12px`), `gap-2.5` (`10px` between the "G" mark and label), `rounded-lg`, `text-sm font-medium`, centered icon + label.

### States

| State | Visual & behaviour |
|---|---|
| **Default (idle)** | Button enabled, shows Google "G" mark + `"Continue with Google"`. Clicking calls `authClient.signIn.social({ provider: "google", callbackURL: "/app", errorCallbackURL: window.location.origin + "/" })`. The error URL is absolute because a preview's sign-in can fail on production's callback, where `/` would be production's landing (T8). Better Auth adds `?error=<code>` itself; a URL that already has `error` would end up with two. |
| **Loading (signing in)** | Immediately on click: button becomes busy (section 1, "Busy buttons"), label changes to `"Signing in…"`, and the "G" mark is replaced with a small CSS spinner (`motion-reduce:animate-none`). Prevents double-clicks while redirecting to Google. It stays in this state after a successful call, until the browser leaves the page. If the user comes back with the browser's Back button, reset it to **Default** (`pageshow` event with `event.persisted`). |
| **Loading (page)** | The session and `?error=` are only known at request time, and `cacheComponents` is on, so that part renders inside `<Suspense>`. The fallback is the same card with the heading, tagline and footnote, and an empty `h-11` space where the button goes. A signed-in user on the way to `/app` never sees a sign-in button, and the card does not jump. |
| **Sign-in failed (client / network error)** | If `authClient.signIn.social` returns `{ error }` or throws: button re-enables, returns to `"Continue with Google"`, and an error banner (`role="alert"`) appears above the button with `"Could not start Google sign-in. Please try again."` |
| **Sign-in failed (OAuth callback error)** | When `/` loads with an `?error=` search parameter (e.g. user cancelled Google consent, `access_denied`, or an unlisted account tried to sign in while the Google consent screen is in Testing mode): render the error banner (`role="alert"`) above the button. Map known codes to plain copy—`access_denied` → `"Google sign-in was cancelled or not allowed for this account."`; any other value, including a repeated parameter (Next.js passes an array) → `"Sign-in failed. Please try again."` **Never render the raw query parameter value** in the DOM. |
| **Stale session cookie** | Per `spec.md`, if the browser holds an expired or deleted session cookie, `src/app/page.tsx` sees `getSession() === null` and renders the normal **Default** state with no error banner and no redirect loop. |

---

## 4. Screen 2: Minimal signed-in shell & `/app` home (T6)

### Shared shell (`src/app/app/layout.tsx`)

Wraps `/app` and `/app/settings` (and future signed-in pages).

```
┌──────────────────────────────────────────────────────────┐
│ [Skip to main content (sr-only until focused)]           │
├──────────────────────────────────────────────────────────┤
│ Daybook                           Home  Settings  Sign out│
├──────────────────────────────────────────────────────────┤
│ [!] (optional sign-out error banner, only on failure)    │
│                                                          │
│   ┌──────────────────────────────────────────────────┐   │
│   │  <main id="main-content" tabindex="-1">          │   │
│   │                    page content                  │   │
│   │  </main>                                         │   │
│   └──────────────────────────────────────────────────┘   │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

#### Header & navigation details

- **Skip link:** First focusable element in the layout: `<a href="#main-content" className="sr-only focus:not-sr-only ...">Skip to main content</a>`. Its target, `<main id="main-content" tabIndex={-1}>`, is rendered **once, by this layout** (`mx-auto w-full max-w-2xl px-4 py-10 sm:px-6`). Pages return only their content and never their own `<main>`.
- **Top bar (`<header>`):** `border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900`. Inner container `mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6`.
- **Brand link (left):** `<Link href="/app">Daybook</Link>` (`text-base font-semibold tracking-tight`). Not an `<h1>`, so each page owns its own `<h1>`.
- **Navigation (`<nav aria-label="Primary">`, right):** horizontal list (`flex items-center gap-1 sm:gap-2`):
  - Links and the button use `px-2 sm:px-3` and `whitespace-nowrap`, so `Signing out…` still fits at `360px`.
  - `Home` → `/app`
  - `Settings` → `/app/settings` (added in T7, with the page)
  - Active link carries `aria-current="page"` and a subtle pill background (`bg-zinc-100 text-zinc-950 font-medium dark:bg-zinc-800 dark:text-zinc-50`); inactive links use `text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50`.
  - Visual divider (`h-4 w-px bg-zinc-200 dark:bg-zinc-800`, `aria-hidden="true"`) before the sign-out button.
  - `Sign out` (`<button type="button">`): subtle secondary styling (`rounded-lg px-2 sm:px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50`).
- **No user profile block in Phase 1:** `requireSession()` returns `{ userId }` only; keeping the header to brand + nav + `Sign out` avoids extra queries or changes to `src/modules/auth/service/session.ts` in T6.
- **Silent time zone detector (added in T7):** When no time zone is stored (`timeZoneStored` is `false`, see T7), `src/app/app/layout.tsx` renders `<TimeZoneDetector />` inside its own `<Suspense fallback={null}>`. It returns `null` (no visible UI, no layout shift, no blocking spinner) and calls `detectTimeZone` once on mount.

#### Sign-out states

| State | Visual & behaviour |
|---|---|
| **Idle** | Button reads `"Sign out"`, enabled. |
| **Loading (signing out)** | Button becomes busy (section 1, "Busy buttons"), label changes to `"Signing out…"`. Calls `authClient.signOut()`, then loads `/` with a full page load (`window.location.replace("/")`), not `router.push`. With `cacheComponents`, Next.js keeps visited pages hidden in the DOM after a client navigation, and nothing of a signed-in page may stay behind on a shared computer. |
| **Error (sign-out failed)** | If `authClient.signOut()` returns `{ error }` or throws: button re-enables as `"Sign out"`, and a persistent inline error banner (cleared by the next attempt) (`role="alert"`) appears directly below the header: `"Could not sign out. Please try again."` |

### `/app` workspace home (`src/app/app/page.tsx`)

Minimal placeholder until Phase 2 adds lists and tasks.

- Rendered inside the layout's `<main>`.
- **Card:** `rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8`.
- **`<h1>`**: `Welcome to Daybook` (`text-xl font-semibold tracking-tight`).
- **Body (`<p>`)**: `You are signed in. Your lists, tasks, and schedule will appear here next.` (`mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400`).
- **Secondary link** (added in T7, with the page): `<Link href="/app/settings">Manage time zone and week start</Link>` (`mt-5 inline-flex items-center text-sm font-medium underline underline-offset-4`).

---

## 5. Screen 3: Settings (`/app/settings`, T7)

### Layout

Rendered inside the `/app` layout's `<main>`.

```
┌──────────────────────────────────────────────────────────┐
│ Settings                                                 │
│ Choose how dates and weeks work across Daybook.          │
│                                                          │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ [!] (form-level error banner, only on save failure)  │ │
│ │                                                      │ │
│ │ Time zone                                            │ │
│ │ ┌──────────────────────────────────────────────────┐ │ │
│ │ │ Europe/London                                  ▾ │ │ │
│ │ └──────────────────────────────────────────────────┘ │ │
│ │ Used for due dates, calendars, and reminders.        │ │
│ │ (or: Defaulting to UTC until a time zone is saved.)  │ │
│ │ [Use browser time zone (Europe/Paris)] (if differs)  │ │
│ │ (inline error if invalid)                            │ │
│ │                                                      │ │
│ │ Week starts on                                       │ │
│ │ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐      │ │
│ │ │ (•) Monday  │ │ ( ) Sunday  │ │ ( ) Saturday│      │ │
│ │ └─────────────┘ └─────────────┘ └─────────────┘      │ │
│ │ (inline error if invalid)                            │ │
│ │                                                      │ │
│ │ ┌───────────────┐  Settings saved.                   │ │
│ │ │ Save settings │  (always-mounted role="status")    │ │
│ │ └───────────────┘                                    │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────┘
```

### Fields & controls

1. **Page heading**
   - `<h1>`: `Settings` (`text-2xl font-semibold tracking-tight`).
   - Subtitle (`<p>`): `Choose how dates and weeks work across Daybook.` (`mt-1 text-sm text-zinc-600 dark:text-zinc-400`).

2. **Time zone**
   - **`<label htmlFor="time-zone">Time zone</label>`** (`block text-sm font-medium`).
   - **Control:** Native `<select id="time-zone" name="timeZone">` (`mt-2 block h-11 w-full rounded-lg border border-zinc-500 bg-white dark:bg-zinc-950 px-3 text-sm`).
   - **Options:**
     - Build the list on the server and pass it to the form as a prop. Server and browser lists can differ, and building it in both would break hydration.
     1. `"UTC"` first.
     2. All IANA names from `Intl.supportedValuesOf("timeZone")` (excluding duplicate `"UTC"`), sorted alphabetically.
     3. The list has only one name per zone (Node returns `Asia/Calcutta`, not `Asia/Kolkata`). If the stored zone, or the browser's zone, is valid but not in the list, add it as an option, so a stored value is never silently replaced when opening the page.
   - **Pre-selected value when nothing is stored:** `UTC` in the server's HTML, then the browser's time zone once hydrated, unless the user has already changed the field. This is the same value the detector saves. Without it, a user who opens settings first and only changes the week start would save `UTC` as a chosen time zone, and detection never replaces a stored one.
   - **Helper text (`<p id="time-zone-help">`)** linked via `aria-describedby`:
     - Normally: `Used for due dates, calendars, and reminders.`
     - When nothing is stored and the browser's time zone is not known (before hydration, or unavailable): `Defaulting to UTC until a time zone is saved.`
   - **Browser time zone shortcut (progressive client enhancement):** Once hydrated, if `Intl.DateTimeFormat().resolvedOptions().timeZone` is a valid IANA zone and differs from the currently selected value in the `<select>`, show a subtle inline text button below the helper text: `Use browser time zone (<browserZone>)` (`type="button"`). Clicking it updates the `<select>` value (it does **not** auto-save; the user still clicks `Save settings`). If the browser zone matches the selected value or is unavailable, do not render the button.

3. **Week starts on**
   - **`<fieldset>`** with **`<legend className="text-sm font-medium">Week starts on</legend>`**.
   - **3 radio options** (`name="weekStart"`, values matching `Date#getDay` and `user_settings.week_start`):
     - `Monday` (`value="1"`, default when no row exists)
     - `Sunday` (`value="0"`)
     - `Saturday` (`value="6"`)
   - **Layout:** `mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3`. Each option is a `<label>` card (`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-zinc-500 px-3.5 py-2.5 text-sm font-medium`) containing a visible native `<input type="radio" name="weekStart" value="..." />`. Selected option highlights with `has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-50 dark:has-[:checked]:border-zinc-100 dark:has-[:checked]:bg-zinc-800/60`.

4. **Submit row**
   - Flex row (`mt-6 flex flex-wrap items-center gap-4`).
   - **Submit button:** `<button type="submit">` labeled `Save settings` (`h-11 rounded-lg px-5 text-sm font-medium`).
   - **Status region:** Always mounted in the DOM from initial render: `<p role="status" aria-live="polite" className="text-sm text-emerald-700 dark:text-emerald-400">{statusMessage}</p>`. Mounting it from the start guarantees screen readers announce `"Settings saved."` when it updates.

### States

| State | Visual & behaviour |
|---|---|
| **Loading (page)** | Settings are read at request time, so the form renders inside `<Suspense>`. The heading and subtitle show at once; the fallback is the card with `<p>Loading settings…</p>`. |
| **Loaded (default)** | Form shows the user's saved `timeZone` (or the pre-selected value above if none is stored) and `weekStart` (default `1` / Monday). Status region is empty. |
| **Dirty (edited before saving)** | Changing either field clears any previous `"Settings saved."` message and clears that field's validation error so feedback is never stale. |
| **Saving (pending)** | Submit button becomes busy (section 1, "Busy buttons"), label becomes `"Saving…"`. Previous `"Settings saved."` and error messages clear while the request is in flight. |
| **Saved** | Submit button returns to `"Save settings"` (enabled). The mounted `role="status"` region announces `"Settings saved."`. If the user previously saw `"Defaulting to UTC until a time zone is saved."`, helper text updates to `"Used for due dates, calendars, and reminders."` |
| **Validation error (invalid field value)** | Server action `saveSettings` rejects invalid `timeZone` or `weekStart` via Zod and stores nothing. Invalid field gets `aria-invalid="true"`, a red border (`border-red-500`), and an inline error `<p id="<field>-error" role="alert">` referenced in `aria-describedby`. Exact messages: `"Choose a valid IANA time zone."` and `"Week start must be Sunday, Monday, or Saturday."` Submitted values stay intact in the form: keep both fields in React state, because React resets uncontrolled fields after a form action. |
| **Leaving and returning** | Next.js keeps the page's state while the user visits another `/app` page. Unsaved choices may stay; clear the status and error messages when the page is hidden, so an old `"Settings saved."` never greets the user. |
| **Unexpected / server error** | Error banner (`role="alert"`) appears at the top of the settings card: `"Could not save your settings. Please try again."` Nothing is stored; submitted values remain in the form; button re-enables. |

---

## 6. Copy reference

All user-facing copy for T6 and T7 (no third-party task manager names or borrowed copy):

| Location | Element | Copy |
|---|---|---|
| `/` | `<h1>` | `Daybook` |
| `/` | Tagline | `Your tasks, calendar, and daily focus in one place.` |
| `/` | Sign-in button (idle / loading) | `Continue with Google` / `Signing in…` |
| `/` | Footnote | `Sign in with your Google account. No password to manage.` |
| `/` | Error (client/network) | `Could not start Google sign-in. Please try again.` |
| `/` | Error (`?error=access_denied`) | `Google sign-in was cancelled or not allowed for this account.` |
| `/` | Error (other `?error=`) | `Sign-in failed. Please try again.` |
| `/app` shell | Skip link | `Skip to main content` |
| `/app` shell | Nav links | `Home`, `Settings` |
| `/app` shell | Sign-out button (idle / loading) | `Sign out` / `Signing out…` |
| `/app` shell | Sign-out error | `Could not sign out. Please try again.` |
| `/app` | `<h1>` | `Welcome to Daybook` |
| `/app` | Body | `You are signed in. Your lists, tasks, and schedule will appear here next.` |
| `/app` | Link | `Manage time zone and week start` |
| `/app/settings` | `<h1>` | `Settings` |
| `/app/settings` | Subtitle | `Choose how dates and weeks work across Daybook.` |
| `/app/settings` | Loading (page) | `Loading settings…` |
| `/app/settings` | Time zone label | `Time zone` |
| `/app/settings` | Time zone helper (normal) | `Used for due dates, calendars, and reminders.` |
| `/app/settings` | Time zone helper (not stored, browser zone unknown) | `Defaulting to UTC until a time zone is saved.` |
| `/app/settings` | Browser zone shortcut | `Use browser time zone (<zone>)` |
| `/app/settings` | Week start legend & options | `Week starts on` — `Monday`, `Sunday`, `Saturday` |
| `/app/settings` | Submit button (idle / pending) | `Save settings` / `Saving…` |
| `/app/settings` | Saved status | `Settings saved.` |
| `/app/settings` | Validation error (time zone) | `Choose a valid IANA time zone.` |
| `/app/settings` | Validation error (week start) | `Week start must be Sunday, Monday, or Saturday.` |
| `/app/settings` | Unexpected save error | `Could not save your settings. Please try again.` |

---

## 7. Accessibility checklist

DeepSeek must meet every item in T6 and T7; Gemini Neon verifies them in second review:

- [ ] **Landmarks & headings:** Every page has one `<main>` and one visible `<h1>`. `/app` shell has `<header>`, `<nav aria-label="Primary">`, and a `Skip to main content` link targeting `#main-content`.
- [ ] **Keyboard navigation:** All links, buttons, the time zone `<select>`, and week start radios are reachable and operable with `Tab`, `Shift+Tab`, `Enter`, `Space`, and Arrow keys (for the radio group). No keyboard traps.
- [ ] **Visible focus:** Every interactive element shows a high-contrast `focus-visible` outline (`outline-2 outline-offset-2`). Never suppress focus outlines.
- [ ] **Form semantics:** Time zone `<select>` has an explicit `<label htmlFor="time-zone">`; week start radios are grouped in `<fieldset>` + `<legend>`. Helper text and field errors are wired via `aria-describedby`; invalid controls set `aria-invalid="true"`.
- [ ] **Live regions:** Error banners and field errors use `role="alert"`. The settings saved confirmation uses a `role="status"` region mounted in the DOM from the initial render.
- [ ] **Contrast & colour independence:** All text meets ≥ 4.5:1 contrast in both light and dark modes (`prefers-color-scheme`). Error and selected states never rely on colour alone (text messages, borders, native checked radio indicator).
- [ ] **Motion:** Any loading spinner honours `prefers-reduced-motion` (`motion-reduce:animate-none`).
- [ ] **Decorative SVGs:** The Google "G" mark has `aria-hidden="true"` and `focusable="false"`.

---

## 8. Scope split between T6 and T7

- **T6 builds:**
  - `/` signed-out landing (`src/app/page.tsx` + Google sign-in client button).
  - `/app` layout shell (`src/app/app/layout.tsx`, header, nav, `Sign out` client button, skip link).
  - `/app` home page (`src/app/app/page.tsx`).
  - `src/app/layout.tsx` metadata (`Daybook`) and `src/app/globals.css` `body` font-family cleanup.
  - No links to `/app/settings` yet: each merge deploys to production, and the page would be a 404 until T7.
  - The layout's `requireSession()` does not protect the pages on its own: each `/app` page calls it too (spec.md). Session reads go inside `<Suspense>` (`cacheComponents` is on).
- **T7 builds:**
  - The `Settings` nav link and the link on `/app`.
  - `TimeZoneDetector` invisible client component mounted in `src/app/app/layout.tsx` when `timeZoneStored` is `false`.
  - `/app/settings` page (`src/app/app/settings/page.tsx`), settings form client component, and `saveSettings` / `detectTimeZone` server actions.
