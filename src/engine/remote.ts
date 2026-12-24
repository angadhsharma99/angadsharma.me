import { scrollToY } from './input';

/**
 * Arrow keys that move between controls: always on a television, and on a computer only inside
 * groups marked `data-arrows`, so everywhere else the arrows still scroll the page.
 */
const TV = /SMART-?TV|Tizen|Web0S|webOS|NetCast|BRAVIA|HbbTV|VIDAA|GoogleTV|Android TV|CrKey|AFT[A-Z]|AppleTV|Roku/i;
export const onTelevision = TV.test(navigator.userAgent) || new URLSearchParams(location.search).has('tv');

const CONTROLS = 'a[href],button:not([disabled]),input:not([disabled]),[role=button][tabindex="0"],[role=log][tabindex="0"]';
const WAY: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const shown = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && !el.closest('[inert]') && getComputedStyle(el).visibility !== 'hidden';
};

/** The nearest control that way. Being in line counts for more than being close. */
function nearest(from: DOMRect, [dx, dy]: [number, number], among: Element[]): HTMLElement | null {
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;
  let best: Element | null = null;
  let least = Infinity;
  for (const el of among) {
    const r = el.getBoundingClientRect();
    const along = dx ? (dx > 0 ? r.left - from.right : from.left - r.right) : dy > 0 ? r.top - from.bottom : from.top - r.bottom;
    const centre = dx ? (r.left + r.width / 2 - cx) * dx : (r.top + r.height / 2 - cy) * dy;
    if (centre <= 2 || along < -Math.min(dx ? from.width : from.height, dx ? r.width : r.height) * 0.5) continue;
    const across = dx ? Math.max(0, Math.max(r.top - from.bottom, from.top - r.bottom)) : Math.max(0, Math.max(r.left - from.right, from.left - r.right));
    const drift = dx ? Math.abs(r.top + r.height / 2 - cy) : Math.abs(r.left + r.width / 2 - cx);
    const cost = Math.max(0, along) + across * 3 + drift * 0.35;
    if (cost < least) {
      least = cost;
      best = el;
    }
  }
  return best as HTMLElement | null;
}

/** The part of the screen between the two fixed bars. */
function clear(): [number, number] {
  const top = document.querySelector('.rail-t')?.getBoundingClientRect();
  const foot = document.querySelector('.rail-b')?.getBoundingClientRect();
  return [(top?.bottom ?? 0) + 12, (foot?.height ? foot.top : window.innerHeight) - 12];
}

function focus(e: KeyboardEvent, el: HTMLElement) {
  e.preventDefault();
  el.focus({ preventScroll: true });
  const [top, foot] = clear();
  const r = el.getBoundingClientRect();
  if (!el.closest('.rail') && (r.top < top || r.bottom > foot)) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

/** Down the page: to the start of the next section, or most of a screen, whichever is nearer. */
function onward(e: KeyboardEvent) {
  e.preventDefault();
  const h = window.innerHeight;
  const next = [...document.querySelectorAll('main > *')].map((el) => el.getBoundingClientRect().top).find((y) => y > 40);
  scrollToY(window.scrollY + (next && next < h * 1.05 ? next : h * 0.75));
}

/**
 * One press of the remote. The page and the two fixed bars are separate places: left and right stay
 * inside the one you are in, so a button in the page never throws you up into the header.
 */
function drive(e: KeyboardEvent, way: [number, number], at: HTMLElement | null) {
  const all = (root: ParentNode | null) => (root ? [...root.querySelectorAll(CONTROLS)].filter((el) => el !== at && shown(el)) : []);
  const dialog = document.querySelector<HTMLElement>('[role=dialog]');
  const main = document.querySelector('main');
  const [top, foot] = clear();
  const visible = (el: Element) => { const r = el.getBoundingClientRect(); return r.top >= top - 12 && r.bottom <= foot + 12; };
  if (!at || at === document.body || !shown(at)) {
    const first = all(dialog ?? main).find(visible) as HTMLElement | undefined;
    if (first) focus(e, first);
    return;
  }
  const from = at.getBoundingClientRect();
  if (dialog) {
    const near = nearest(from, way, all(dialog));
    if (near) focus(e, near);
    return;
  }
  const bar = at.closest('.rail');
  if (bar) {
    const near = nearest(from, way, way[0] ? all(bar) : all(main).filter(visible));
    if (near) focus(e, near);
    return;
  }
  if (way[0]) {
    // Sideways only reaches what is on the screen, and stops at the edge of it.
    const near = nearest(from, way, all(main).filter(visible));
    if (near) focus(e, near);
    else e.preventDefault();
    return;
  }
  if (way[1] < 0) {
    // Up: the next control in the page, or the header when nothing is closer.
    const near = nearest(from, way, [...all(main), ...all(document.querySelector('.rail-t'))]);
    if (near && near.getBoundingClientRect().bottom > -window.innerHeight * 0.25) focus(e, near);
    return;
  }
  const near = nearest(from, way, all(main));
  // A control below the fold is not next yet. Bring its section into view first.
  if (near && near.getBoundingClientRect().top < foot - 40) return focus(e, near);
  const ended = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
  const last = ended ? nearest(from, way, all(document.querySelector('.rail-b'))) : null;
  if (last) focus(e, last);
  else onward(e);
}

export function startRemote(): () => void {
  document.documentElement.toggleAttribute('data-tv', onTelevision);
  const key = (e: KeyboardEvent) => {
    const way = WAY[e.key];
    if (!way || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const at = document.activeElement as HTMLElement | null;
    // Sliders, text fields and lists use the arrows themselves.
    if (at?.matches('input:not([type=range])') || at?.getAttribute('role') === 'combobox') return;
    if (at?.matches('input[type=range]')) {
      const flat = at.getAttribute('aria-orientation') !== 'vertical';
      if (!onTelevision || (flat ? !!way[0] : !!way[1])) return;
    }
    const group = at?.closest<HTMLElement>('[data-arrows]');
    if (!onTelevision && !group) return;
    if (onTelevision) drive(e, way, at);
    else {
      const near = at && nearest(at.getBoundingClientRect(), way, [...group!.querySelectorAll(CONTROLS)].filter((el) => el !== at && shown(el)));
      if (near) focus(e, near);
    }
  };
  window.addEventListener('keydown', key);
  return () => window.removeEventListener('keydown', key);
}

/** The Back button on a remote. LG sends 461 and Samsung 10009. */
export const isBack = (e: KeyboardEvent) => e.key === 'GoBack' || e.key === 'BrowserBack' || e.keyCode === 461 || e.keyCode === 10009;
