import { useCallback, useSyncExternalStore } from 'react';

/** No mouse and no hover: phones, tablets, folded and unfolded. */
export const TOUCH = '(hover: none) and (pointer: coarse)';
export const isTouch = () => window.matchMedia(TOUCH).matches;

/** False in the ready-made HTML, which is written before anyone knows the screen. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback((fn: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener('change', fn);
    return () => m.removeEventListener('change', fn);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

const never = () => () => {};
/** A value only the visitor's browser knows. `before` is what the ready-made HTML says. */
export const useVisitor = <T>(read: () => T, before: T): T => useSyncExternalStore(never, read, () => before);
