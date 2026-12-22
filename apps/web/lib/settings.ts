'use client';
import { useSyncExternalStore } from 'react';

/** Small personal settings kept in this browser. */
export interface Settings {
  name: string;
}
const KEY = 'tj:settings';
const DEFAULTS: Settings = { name: '' };
const listeners = new Set<() => void>();
let cache: Settings | null = null;

function read(): Settings {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    cache = DEFAULTS;
  }
  return cache;
}

export function saveSettings(s: Partial<Settings>) {
  cache = { ...read(), ...s };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // private mode: keep in memory only
  }
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => DEFAULTS,
  );
}
