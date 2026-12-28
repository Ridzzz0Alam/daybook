// The way to switch the service worker off. Daybook was built without the copy on the device, so a worker of an earlier build has to go.
// Browsers ask for this file again by themselves.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith("daybook-files-")) await caches.delete(name);
      await self.registration.unregister();
    })(),
  );
});
