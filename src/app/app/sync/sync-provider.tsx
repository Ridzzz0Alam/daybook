"use client";

import { createContext, type ReactNode, useContext, useState, useSyncExternalStore } from "react";
import type { Device, DeviceView } from "./device";

/** `isOn`: the app was built with the copy on the device. `isFailed`: this browser cannot keep one. */
export type SyncState = { isOn: boolean; userId: string | null; device: Device | null; isFailed: boolean };

/** Which copy this page has, for the parts of the frame around the pages. `DeviceCopy` opens it, some time after the page is there. */
export class SyncHolder {
  private state: SyncState;
  private readonly listeners = new Set<() => void>();

  constructor(isOn: boolean) {
    this.state = { isOn, userId: null, device: null, isFailed: false };
  }

  readonly get = (): SyncState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  set(part: Partial<Omit<SyncState, "isOn">>): void {
    this.state = { ...this.state, ...part };
    for (const listener of [...this.listeners]) listener();
  }

  /** Waits until the copy is open, or cannot be. False if that takes too long. */
  async opened(longestMs = 10_000): Promise<boolean> {
    const isDone = () => this.state.userId !== null && (this.state.device !== null || this.state.isFailed);
    if (isDone()) return true;
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const unsubscribe = this.subscribe(() => isDone() && resolve(true));
    const timer = setTimeout(() => resolve(false), longestMs);
    return promise.finally(() => {
      unsubscribe();
      clearTimeout(timer);
    });
  }
}

const SyncContext = createContext<SyncHolder | null>(null);

export function SyncProvider({ isOn, children }: { isOn: boolean; children: ReactNode }) {
  const [holder] = useState(() => new SyncHolder(isOn));
  return <SyncContext value={holder}>{children}</SyncContext>;
}

export function useSyncHolder(): SyncHolder {
  const holder = useContext(SyncContext);
  if (!holder) throw new Error("useSyncHolder needs a SyncProvider around it");
  return holder;
}

export function useDevice(): Device | null {
  const holder = useSyncHolder();
  return useSyncExternalStore(holder.subscribe, () => holder.get().device, () => null);
}

const NOTHING = () => () => {};

/** The state of the copy on the device, or `null` as long as there is none. */
export function useDeviceView(): DeviceView | null {
  const device = useDevice();
  return useSyncExternalStore(device?.subscribe ?? NOTHING, () => device?.getView() ?? null, () => null);
}

function subscribeToConnection(listener: () => void): () => void {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** What the browser says. With a connection, the server may still be out of reach. */
export const useIsOnline = (): boolean => useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);

/** For what only the server can do. Without the copy on the device nothing works offline, and nothing says so. */
export function useLacksConnection(): boolean {
  const isOnline = useIsOnline();
  return useSyncHolder().get().isOn && !isOnline;
}
