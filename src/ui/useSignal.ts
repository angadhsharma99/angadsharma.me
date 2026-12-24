import { useSyncExternalStore } from 'react';
import { getSignal, subscribeSignal } from '../engine/theme';

export const useSignal = () => useSyncExternalStore(subscribeSignal, getSignal, () => 'vermilion');
