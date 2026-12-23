/** Local persistence so a reload never loses the learner's place, chat, or half-written German. */

import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = 'deutsch-harness:v1:';

export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== typeof fallback) return fallback;
    if (Array.isArray(fallback) !== Array.isArray(parsed)) return fallback;
    if (typeof fallback === 'object' && fallback !== null && !Array.isArray(fallback)) {
      return { ...fallback, ...(parsed as Partial<T>) };
    }
    return parsed as T;
  } catch {
    // Unreadable or blocked storage: start fresh instead of crashing the lesson.
    return fallback;
  }
}

export function writeStored<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked. The app keeps working for this visit.
  }
}

/** Remove every saved entry whose key starts with `keyPrefix`. */
export function clearStored(keyPrefix: string): void {
  try {
    const full = PREFIX + keyPrefix;
    const doomed: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(full)) doomed.push(key);
    }
    doomed.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Nothing to clear when storage is blocked.
  }
}

/** Like `useState`, but the value is restored on reload. `initial` is only read on mount. */
export function usePersisted<T>(key: string, initial: T): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readStored(key, initial));
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    writeStored(key, value);
  }, [key, value]);
  const update = useCallback((next: T | ((prev: T) => T)) => setValue(next), []);
  return [value, update];
}
