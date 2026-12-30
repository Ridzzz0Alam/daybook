# 0017: The copy on the device, and opening without a connection

- **Status:** accepted, 2026-12-25. The trial worked on the laptop and on the human's phone (OnePlus 7, Chrome): opening after a restart of the browser, other addresses, a part that loads later, and a task added offline
- **Date:** 2026-12-25
- **Deciders:** owner, Claude Opus 5.6 (draft)

## Context

Daybook has to open at any `/app` address without a connection, with all tasks (spec 005). Its pages are made on the server with the user's data in them. Next.js 16.5 can
retry failed requests, but its guide says that loading a page offline needs a service worker. We tried it in a throwaway branch before deciding.

## Options considered

1. **Store the pages that were visited.** Little work. Cons: only those pages open, with old data, and private data lies in a second place.
2. **One empty frame for all addresses.** The service worker stores one page without user data, and all files of the app. If the server cannot be reached, it answers
   every `/app` address with the frame, which draws itself from the copy on the device.
3. **Always the frame, also with a connection.** One way to load instead of two. Cons: the first visit shows nothing until the scripts have run, slower than now.

For the service worker itself: Serwist, or a file of our own.

## Decision

Option 2, with our own service worker. The trial needed about 40 lines for it, and Serwist would mostly add ways to cache that we do not use.

- Pages: the server first, the frame if it does not answer within four seconds. Files of the app have a hash in their name, so the stored ones are always right.
- The build writes the list of files (now 70, 2.3 MB before compression). All are stored at once, because a part that loads later would be missing offline.
- In the frame, going to another address uses the browser's history and no request.
- Tasks are stored in blocks of 250, not one by one. Reading 10,000 took 26 to 49 ms in the trial, against 520 to 690 ms one by one. The blocks were read second, so
  a part of the difference may be a warm start; 005-T3 measures it again.

## Consequences

- There are two ways to open a page. The e2e tests need both.
- The frame is made without knowing its address. What depends on the address may only show after the first render, or React reports a difference.
- A new version is used at once, but an old page may be open and still load a part of itself. So each build has its own store of files, each page holds a Web Lock with the
  name of its build, and the worker deletes a store only if nobody holds its lock.
- The router of Next.js believes that the frame is at `/frame`. Its links would load a page over the frame, and so would `refresh()` in a server action. So in the frame no
  server action refreshes, and what only the server has (the settings, with a connection) is opened as a new page.
- The last user, their time zone, first day of the week and language are kept in `localStorage`, because the frame needs them before it can show a date.
- Switching it off (since 005-T4c, without `DEVICE_COPY_ENABLED`): a release whose `/sw.js` deletes the stores `daybook-files-*` and removes itself. Browsers ask for it at the
  next visit. The file that did this is `scripts/service-worker/remove-worker.js` in commit `49e7b91`.
- Safari deletes what a site stored after 7 days of use of the browser without visiting it. WebKit's pages say that installed web apps are exempt. Those pages are
  some years old, and we have no Apple device to try it. What was sent is safe on the server; what was not could be lost. So Daybook advises to install it there.

## What would change our mind

A supported way in Next.js to load pages offline.
