import { useMemo, useSyncExternalStore, type RefObject } from 'react';
import { whileSeen } from '../engine/sight';
import { getService, subscribeService } from './service';

/** The service before it has started: what the ready-made HTML shows. */
const cold = getService();

/**
 * The live service, a few times a second. With `near`, only while that is on or close to the screen:
 * the rest of the time the component keeps the last reading and is left alone.
 */
export function useService(near?: RefObject<Element | null>) {
  const store = useMemo(() => {
    let seen = !near;
    let held = cold;
    return {
      read: () => (seen ? (held = getService()) : held),
      subscribe(fn: () => void) {
        const stop = subscribeService(() => seen && fn());
        const unsee = near?.current && whileSeen(near.current, (now) => {
          seen = now;
          if (now) fn();
        }, { rootMargin: '240px' });
        return () => {
          stop();
          unsee?.();
        };
      },
    };
  }, [near]);
  return useSyncExternalStore(store.subscribe, store.read, () => cold);
}
