'use client';

import { useEffect, useState } from 'react';

/**
 * Returns `value` delayed by `delayMs`, resetting the timer on every change.
 *
 * This exists to throttle *network* calls, not renders — `useDeferredValue`
 * defers an expensive re-render off the live value but still lets every
 * keystroke reach the SWR key, which is the opposite of what the search box
 * needs.
 */
export function useDebounce<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
