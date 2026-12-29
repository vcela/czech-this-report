"use client";

import { useCallback, useSyncExternalStore } from "react";

type Flags = Record<string, boolean>;

/* Ticks kept in the visitor's browser, shared by every component using the same key. */
const EMPTY: Flags = {};
const cache = new Map<string, Flags>();
const listeners = new Set<() => void>();

function read(key: string): Flags {
  const hit = cache.get(key);
  if (hit) return hit;
  let value = EMPTY;
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null");
    if (raw && typeof raw === "object") value = raw as Flags;
  } catch {
    /* private mode or damaged data */
  }
  cache.set(key, value);
  return value;
}

function write(key: string, value: Flags): void {
  cache.set(key, value);
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* the ticks last until the page is closed */
  }
  listeners.forEach((cb) => cb());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

export function useFlags(key: string) {
  const flags = useSyncExternalStore(subscribe, () => read(key), () => EMPTY);
  const toggle = useCallback((id: string) => write(key, { ...read(key), [id]: !read(key)[id] }), [key]);
  const clear = useCallback(() => write(key, {}), [key]);
  return { flags, toggle, clear };
}
