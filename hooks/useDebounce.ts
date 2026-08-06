'use client';

import { useEffect, useState } from 'react';

/**
 * Returns `value` delayed by `delayMs`, resetting the timer on every change.
 *
 * This exists to throttle *network* calls, not renders — `useDeferredValue`
 * defers an expensive re-render off the live value but still lets every
 * keystroke reach the TanStack Query key, which is the opposite of what the
 * search box needs. A new key is a new cache entry and therefore a new request,
 * so six characters typed at speed would be six trips to Q7.
 */
export function useDebounce<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
