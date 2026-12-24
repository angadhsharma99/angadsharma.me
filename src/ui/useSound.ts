import { useSyncExternalStore } from 'react';
import { isSoundOn, subscribeSound } from '../engine/sound';

export const useSound = () => useSyncExternalStore(subscribeSound, isSoundOn, () => false);
