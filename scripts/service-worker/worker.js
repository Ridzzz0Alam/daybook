// The service worker of Daybook (ADR 0017). The build fills in BUILD and FILES and writes this to `public/sw.js`.
// It keeps the files of the app and one empty frame. It never keeps anything of a user.
const BUILD = "__BUILD__";
const FILES = ["__FILES__"];

const PREFIX = "daybook-files-";
const CACHE = PREFIX + BUILD;
const FRAME = "/frame";
/** After this, a server that does not begin to answer counts as out of reach. */
const LONGEST_WAIT_MS = 4_000;

self.addEventListener("install", (event) => {
  event.waitUntil(store());
});

async function store() {
  const cache = await caches.open(CACHE);
  try {
    const frame = await fetch(FRAME, { cache: "reload" });
    if (!frame.ok || frame.redirected) throw new Error("There is no frame");
    const html = await frame.clone().text();
    const linked = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?]+)/g)].map((match) => match[1]);
    // While a new version goes live, the frame can still be that of the old one. The browser tries again with a later page.
    if (linked.length === 0 || linked.some((file) => !FILES.includes(file))) throw new Error("The frame is of another build");
    await Promise.all(
      FILES.map(async (file) => {
        // The name has a hash of what is in it, so a file that an earlier build had too is the same.
        const response = (await caches.match(file, { ignoreVary: true })) ?? (await fetch(file));
        if (!response.ok) throw new Error(`No ${file}`);
        await cache.put(file, response);
      }),
    );
    await cache.put(FRAME, frame);
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
  // Without waiting for other pages: those keep their files, see `removeOld`.
  await self.skipWaiting();
}

self.addEventListener("activate", (event) => {
  event.waitUntil(removeOld().then(() => self.clients.claim()));
});

/** An open page may still load a part of its own build. It holds a lock with the name of that (`register-worker.ts`). */
async function removeOld() {
  const { held = [] } = await self.navigator.locks.query();
  const inUse = new Set(held.map(({ name }) => name));
  const names = await caches.keys();
  // A newer worker is just filling its store, which looks unused. It will remove what is old itself.
  const { installing, waiting } = self.registration;
  if (installing || waiting) return;
  for (const name of names) {
    if (name.startsWith(PREFIX) && name !== CACHE && !inUse.has(name)) await caches.delete(name);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const isPage = url.pathname === "/" || url.pathname === "/app" || url.pathname.startsWith("/app/");
  if (request.mode === "navigate" && isPage) {
    event.respondWith(page(request));
    event.waitUntil(removeOld());
  } else if (url.pathname.startsWith("/_next/static/")) {
    // The name says which file it is, whatever the host adds after it.
    event.respondWith(caches.match(request, { ignoreVary: true, ignoreSearch: true }).then((known) => known ?? fetch(request)));
  }
});

/** From the server, as always. Its redirects go to the browser as they are. Only if it cannot be reached, the frame. */
async function page(request) {
  const frame = await (await caches.open(CACHE)).match(FRAME);
  if (!frame) return fetch(request);
  const tooLong = new AbortController();
  const timer = setTimeout(() => tooLong.abort(), LONGEST_WAIT_MS);
  try {
    return await fetch(request, { signal: tooLong.signal });
  } catch {
    return frame;
  } finally {
    // The answer has begun. The rest of it may take longer.
    clearTimeout(timer);
  }
}
