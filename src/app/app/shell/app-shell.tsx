"use client";

import Link from "next/link";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CloseIcon, MenuIcon, SearchIcon } from "./icons";
import { focusRing } from "./styles";

/** Tailwind's `lg`: from here on the sidebar is always on the page. */
const WIDE = "(min-width: 64rem)";

export const MAIN_CONTENT = "main-content";

const CloseDrawer = createContext(() => {});

/** For what is in the sidebar and goes to a page without a link. Links close the drawer by themselves. */
export const useCloseDrawer = () => useContext(CloseDrawer);

const Announce = createContext<(message: string) => void>(() => {});

/** Tells a screen reader what happened. The message is outside the drawer and the page, so either may close or change. */
export const useAnnounce = () => useContext(Announce);

const SetCovered = createContext<(isCovered: boolean) => void>(() => {});

function subscribeToWide(listener: () => void) {
  const wide = window.matchMedia(WIDE);
  wide.addEventListener("change", listener);
  return () => wide.removeEventListener("change", listener);
}

/**
 * For something in the page that covers everything else on small screens. While `isOpen` is true there, this makes the
 * bar at the top `inert`, and returns true so that the page can do the same with the rest of itself.
 */
export function useCover(isOpen: boolean): boolean {
  const isWide = useSyncExternalStore(
    subscribeToWide,
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
  const setCovered = useContext(SetCovered);
  const isCovered = isOpen && !isWide;
  useLayoutEffect(() => {
    setCovered(isCovered);
    return () => setCovered(false);
  }, [isCovered, setCovered]);
  return isCovered;
}

const iconButton = `flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface-hover ${focusRing}`;

/**
 * The frame of every signed-in page. There is one sidebar: beside the page on wide screens, and a drawer over it on
 * small ones. While the drawer is open the rest is `inert`, which keeps the focus and a screen reader inside it.
 */
export function AppShell({ title, sidebar, children }: { title: ReactNode; sidebar: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [covered, setCovered] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const trigger = openButton.current;
    const wide = window.matchMedia(WIDE);
    const close = () => setOpen(false);
    closeButton.current?.focus();
    wide.addEventListener("change", close);
    window.addEventListener("popstate", close);
    return () => {
      wide.removeEventListener("change", close);
      window.removeEventListener("popstate", close);
      trigger?.focus();
    };
  }, [open]);

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:flex-row">
      <a
        href={`#${MAIN_CONTENT}`}
        inert={open || covered}
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-surface-card focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:outline-2 focus:outline-offset-2 focus:outline-focus-ring"
      >
        Skip to main content
      </a>
      <header
        inert={open || covered}
        className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border-hairline bg-surface-card px-2 lg:hidden"
      >
        <button
          ref={openButton}
          type="button"
          aria-label="Open navigation"
          aria-expanded={open}
          aria-controls="app-sidebar"
          onClick={() => setOpen(true)}
          className={iconButton}
        >
          <MenuIcon />
        </button>
        <p className="truncate text-sm font-medium">{title}</p>
        <Link href="/app/search" aria-label="Search" className={`${iconButton} ml-auto`}>
          <SearchIcon />
        </Link>
      </header>

      {open ? <div aria-hidden="true" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-black/40" /> : null}
      <aside
        id="app-sidebar"
        tabIndex={-1}
        role={open ? "dialog" : undefined}
        aria-modal={open ? "true" : undefined}
        aria-label="Navigation"
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        onClick={(event) => {
          if ((event.target as Element).closest("a")) setOpen(false);
        }}
        className={`flex flex-col overflow-y-auto border-r border-border-hairline bg-surface-sidebar p-2 outline-none max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-40 max-lg:w-[280px] max-lg:max-w-[85vw] max-lg:duration-150 max-lg:motion-reduce:transition-none lg:w-64 lg:shrink-0 ${
          // Opening shows it at once: the focus cannot move into something that is still becoming visible.
          open
            ? "max-lg:transition-[translate]"
            : "max-lg:invisible max-lg:-translate-x-full max-lg:transition-[translate,visibility]"
        }`}
      >
        <div className="flex min-h-11 items-center justify-between pl-3">
          <span className="text-base font-semibold tracking-tight">Daybook</span>
          <button
            ref={closeButton}
            type="button"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className={`${iconButton} lg:hidden`}
          >
            <CloseIcon />
          </button>
        </div>
        <CloseDrawer value={() => setOpen(false)}>
          <Announce value={setAnnouncement}>{sidebar}</Announce>
        </CloseDrawer>
      </aside>

      <main
        id={MAIN_CONTENT}
        tabIndex={-1}
        inert={open}
        className="min-w-0 flex-1 bg-surface-card outline-none lg:overflow-y-auto"
      >
        <Announce value={setAnnouncement}>
          <SetCovered value={setCovered}>{children}</SetCovered>
        </Announce>
      </main>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
