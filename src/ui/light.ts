import { pour } from '../engine/photons';

/**
 * Light goes where you point. It fills a button from the exact place the pointer came in, and the stage
 * pours loose light down into it. One set of listeners serves every button on the page.
 */
export function startLight(): () => void {
  const at = (el: HTMLElement, x: number, y: number) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--x', `${(x - r.left).toFixed(1)}px`);
    el.style.setProperty('--y', `${(y - r.top).toFixed(1)}px`);
    el.style.setProperty('--far', `${Math.ceil(Math.hypot(r.width, r.height)) + 4}px`);
  };
  const key = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('.key') : null);
  const over = (e: PointerEvent) => {
    const el = key(e.target);
    if (el === pour.el || e.pointerType === 'touch') return;
    if (el) at(el, e.clientX, e.clientY);
    pour.el = el;
  };
  const focus = (e: FocusEvent) => {
    const el = key(e.target);
    if (!el || !el.matches(':focus-visible')) return;
    const r = el.getBoundingClientRect();
    at(el, r.left + 20, r.top);
    pour.el = el;
  };
  const leave = (e: Event) => {
    if (key(e.target) === pour.el) pour.el = null;
  };
  const click = (e: MouseEvent) => {
    const el = key(e.target);
    if (!el) return;
    pour.burst = el;
    pour.age = 0;
  };
  document.addEventListener('pointerover', over, { passive: true });
  document.addEventListener('focusin', focus);
  document.addEventListener('focusout', leave);
  document.addEventListener('click', click);
  return () => {
    document.removeEventListener('pointerover', over);
    document.removeEventListener('focusin', focus);
    document.removeEventListener('focusout', leave);
    document.removeEventListener('click', click);
    pour.el = null;
  };
}
