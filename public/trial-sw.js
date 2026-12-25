const CACHE = "trial-2";
const FRAME = "/trial-frame";
const isFile = (url) => url.origin === self.location.origin && url.pathname.startsWith("/_next/static/");

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const response = await fetch(FRAME, { cache: "reload" });
    if (!response.ok || response.redirected) throw new Error("No frame");
    const html = await response.clone().text();
    const files = (await (await fetch("/trial-files.json", { cache: "reload" })).json());
    const linked = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((match) => match[1]);
    await cache.addAll([...new Set([...linked, ...files])]);
    await cache.put(FRAME, response);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (event.request.mode === "navigate") {
    event.respondWith((async () => {
      try { return await fetch(event.request, { signal: AbortSignal.timeout(4000) }); }
      catch { return (await caches.match(FRAME)) ?? Response.error(); }
    })());
  } else if (isFile(url)) {
    event.respondWith(caches.match(event.request, { ignoreVary: true }).then((hit) => hit ?? fetch(event.request)));
  }
});
