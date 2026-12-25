"use client";
import { usePathname } from "next/navigation";
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react";

const Lazy = lazy(() => import("./lazy-part"));

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("trial", 2);
    request.onupgradeneeded = () => {
      for (const name of [...request.result.objectStoreNames]) request.result.deleteObjectStore(name);
      request.result.createObjectStore("tasks", { keyPath: "id" });
      request.result.createObjectStore("blocks");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
const done = <T,>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

type Task = { id: string; title: string };

/** As large as a real task. */
const full = (n: number) => ({
  title: `Task ${n}`, notes: n % 5 ? "" : "Some notes. ".repeat(20), listId: "0193a000-0000-7000-8000-000000000001", parentId: null, columnId: null,
  priority: n % 4, position: `a${n}`, completedAt: null, dueDate: "2027-03-05", dueAt: null, startDate: null, startAt: null, timeZone: null, deletedAt: null,
  clocks: { title: "1734469200000-0003-01939f5e-8c00-7000-8000-00000000000a", dates: "1734469200000-0003-01939f5e-8c00-7000-8000-00000000000a" },
});

export function Frame({ from }: { from: "server" | "device" }) {
  const current = usePathname();
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  const pathname = hydrated ? current : "…";
  const [blockMs, setBlockMs] = useState(0);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [ms, setMs] = useState(0);
  const [online, setOnline] = useState(true);
  const [ready, setReady] = useState(false);
  const [showLazy, setShowLazy] = useState(false);
  const [persisted, setPersisted] = useState("?");

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    void (async () => {
      const db = await open();
      const count = await done(db.transaction("tasks").objectStore("tasks").count());
      if (count === 0) {
        const store = db.transaction("tasks", "readwrite").objectStore("tasks");
        for (let n = 1; n <= 10_000; n += 1) store.put({ id: String(n).padStart(5, "0"), ...full(n) });
        const all = Array.from({ length: 10_000 }, (_, n) => ({ id: String(n + 1).padStart(5, "0"), ...full(n + 1) }));
        const blocks = db.transaction("blocks", "readwrite").objectStore("blocks");
        for (let n = 0; n < 10_000; n += 250) blocks.put(all.slice(n, n + 250), n);
        await done(blocks.count());
      }
      const start = performance.now();
      setTasks(await done(db.transaction("tasks").objectStore("tasks").getAll()));
      setMs(Math.round(performance.now() - start));
      const second = performance.now();
      await done(db.transaction("blocks").objectStore("blocks").getAll());
      setBlockMs(Math.round(performance.now() - second));
      await navigator.serviceWorker?.register("/trial-sw.js", { scope: "/trial" });
      await navigator.serviceWorker?.ready;
      setReady(true);
      setPersisted(String(await navigator.storage?.persist?.()));
    })();
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  async function add() {
    const title = `Added ${online ? "online" : "offline"} at ${new Date().toLocaleTimeString()}`;
    const db = await open();
    const store = db.transaction("tasks", "readwrite").objectStore("tasks");
    await done(store.put({ id: `z${Date.now()}`, title }));
    setTasks(await done(db.transaction("tasks").objectStore("tasks").getAll()));
  }
  const go = (path: string) => window.history.pushState(null, "", path);
  const button = "min-h-11 rounded-lg border px-4 text-left";

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-3 p-4">
      <h1 className="text-xl font-semibold">Offline trial</h1>
      <p data-test="ready">{ready ? "Ready for offline" : "Getting ready…"}</p>
      <ul className="text-sm">
        <li data-test="path">Address: {pathname}</li>
        <li data-test="from">Page came from: {from}</li>
        <li>Connection: {online ? "yes" : "no"}</li>
        <li data-test="count">Tasks on this device: {tasks ? `${tasks.length}, read in ${ms} ms, in blocks ${blockMs} ms` : "…"}</li>
        <li>Storage is permanent: {persisted}</li>
      </ul>
      <button type="button" className={button} onClick={add}>Add a task</button>
      <button type="button" className={button} onClick={() => go("/trial/lists/work")}>Go to a list</button>
      <button type="button" className={button} onClick={() => go("/trial/calendar?view=month")}>Go to the calendar</button>
      <button type="button" className={button} onClick={() => setShowLazy(true)}>Open a part that loads later</button>
      {showLazy ? <Suspense fallback={<p>Loading…</p>}><Lazy /></Suspense> : null}
      <h2 className="font-medium">Last tasks</h2>
      <ul data-test="tasks" className="text-sm">{tasks?.slice(-5).reverse().map((task) => <li key={task.id}>{task.title}</li>)}</ul>
    </main>
  );
}
