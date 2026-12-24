import { onTick, PRIORITY } from './ticker';
import { scroll } from './input';
import { whileSeen } from './sight';
import { clamp, Spring } from './spring';

/**
 * How hard the page is being thrown, −1 to 1. The spring is loose on purpose: when scrolling
 * stops, type overshoots upright and settles, like something with mass.
 */
export const shear = { value: 0 };
const spring = new Spring(0, { stiffness: 150, damping: 11, mass: 1 });

/** Headlines on the screen now. Only these are touched, so a scroll never restyles the whole page. */
const leaning = new Set<HTMLElement>();
const lean = (s: number) => (s ? `skewX(${(s * -7).toFixed(3)}deg) scaleY(${(1 + Math.abs(s) * 0.05).toFixed(4)})` : '');
let now = '';

/** Lets fast scrolling lean a headline while it is in view. */
export function addLeaning(el: HTMLElement): () => void {
  const unsee = whileSeen(el, (seen) => {
    if (seen) leaning.add(el);
    else leaning.delete(el);
    el.style.transform = seen ? now : '';
  }, { rootMargin: '80px' });
  return () => {
    unsee();
    leaning.delete(el);
  };
}

export function startKinetics(): () => void {
  return onTick((dt) => {
    spring.target = clamp(scroll.velocity / 3400, -1, 1);
    if (!spring.step(dt) && !shear.value) return;
    shear.value = clamp(spring.value, -1.2, 1.2);
    const next = lean(Math.abs(shear.value) < 0.0005 ? 0 : shear.value);
    if (next === now) return;
    now = next;
    for (const el of leaning) el.style.transform = next;
  }, PRIORITY.scroll + 1);
}
