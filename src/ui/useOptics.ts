import { useSyncExternalStore } from 'react';
import { getOptics, subscribeOptics } from '../engine/optics';

export const useOptics = () => useSyncExternalStore(subscribeOptics, getOptics, getOptics);
