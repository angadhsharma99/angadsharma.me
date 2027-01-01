import { createContext, useContext } from 'react';

export interface AppActions {
  openProject(id: string): void;
  openRole(id: string): void;
  openResume(): void;
  /** Downloads the résumé PDF. */
  getResumePdf(): void;
  /** Sends a request in the Actuator console and scrolls to the answer. */
  request(id: string): void;
  openPalette(): void;
  /** The section index, for screens too narrow for the full frame. */
  openMenu(): void;
  copyEmail(): void;
  toast(message: string): void;
  openLink(href: string, label: string): void;
  /** Steps the background light: full, dim, off. */
  cycleAmbient(): void;
  toggleDebug(): void;
  toggleSound(): void;
  /** Swaps the signal colour. */
  cycleSignal(): void;
  go(section: string): void;
}

export const AppContext = createContext<AppActions | null>(null);

export function useApp(): AppActions {
  const app = useContext(AppContext);
  if (!app) throw new Error('useApp must be used inside AppContext');
  return app;
}

export const SECTIONS = [
  { id: 'home', n: '00', label: 'Start' },
  { id: 'now', n: '00', label: 'JPMorganChase' },
  { id: 'work', n: '01', label: 'Work' },
  { id: 'career', n: '02', label: 'Career' },
  { id: 'craft', n: '03', label: 'Systems' },
  { id: 'lab', n: '04', label: 'Glass' },
  { id: 'contact', n: '05', label: 'Contact' },
] as const;

/** Places inside a section that are worth a direct link. */
export const PLACES: { id: string; n: string; label: string; words: string }[] = [
  { id: 'mesh', n: '00.A', label: 'Service mesh', words: 'topology architecture java kafka redis' },
  { id: 'early-builds', n: '02.C', label: 'Early engineering builds', words: 'personal projects college android kotlin unreal' },
  { id: 'chaos', n: '04.A', label: 'Chaos bay', words: 'load breaker resilience' },
  { id: 'actuator', n: '04.B', label: 'Actuator console', words: 'api endpoints health metrics' },
];

/** Clipboard with a fallback for browsers or frames that refuse the async API. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;opacity:0';
    const host = document.querySelector('[role=dialog]') ?? document.body;
    host.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}
