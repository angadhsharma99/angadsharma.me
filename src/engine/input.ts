import { motion, onTick, PRIORITY } from './ticker';
import { clamp } from './spring';

/** Pointer position in viewport pixels, raw and with inertia. */
export const pointer = {
  x: window.innerWidth * 0.62,
  y: window.innerHeight * 0.4,
  sx: window.innerWidth * 0.62,
  sy: window.innerHeight * 0.4,
  vx: 0,
  vy: 0,
};

/** Page scroll, smoothed for the wheel and native for everything else. */
export const scroll = { y: 0, velocity: 0, progress: 0, max: 1 };

let target = 0;
let current = 0;
let driving = false;
let locks = 0;
let glide: { from: number; to: number; t: number; duration: number } | null = null;

export function lockScroll(): () => void {
  const root = document.documentElement;
  if (locks++ === 0) {
    const gap = window.innerWidth - root.clientWidth;
    root.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    driving = false;
    glide = null;
  }
  return () => {
    if (--locks === 0) {
      root.style.overflow = '';
      document.body.style.paddingRight = '';
    }
  };
}

const maxScroll = () =>
  Math.max(1, document.documentElement.scrollHeight - document.documentElement.clientHeight);

function onWheel(e: WheelEvent) {
  if (locks || motion.reduced || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  // A list with room left to scroll takes the wheel. At its end, the page does.
  const box = (e.target as Element).closest?.('[data-scroll]');
  if (box && box.scrollHeight > box.clientHeight + 1) {
    const room = e.deltaY > 0 ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop;
    if (room > 1) return;
  }
  e.preventDefault();
  const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
  if (!driving) {
    current = window.scrollY;
    target = current;
  }
  glide = null;
  driving = true;
  target = clamp(target + e.deltaY * unit, 0, maxScroll());
}

export function scrollToY(y: number) {
  const to = clamp(y, 0, maxScroll());
  if (motion.reduced) {
    window.scrollTo(0, to);
    return;
  }
  const from = window.scrollY;
  driving = false;
  glide = { from, to, t: 0, duration: clamp(Math.abs(to - from) / 3200, 0.55, 1.3) };
}

export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  scrollToY(el.getBoundingClientRect().top + window.scrollY);
}

/** Starts listeners and the scroll loop. Returns a full clean-up. */
export function startInput(): () => void {
  const move = (e: PointerEvent) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  };
  const stopGlide = () => {
    glide = null;
    driving = false;
  };
  const keys = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) stopGlide();
  };
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('touchstart', stopGlide, { passive: true });
  window.addEventListener('keydown', keys);

  let previous = window.scrollY;
  const stop = onTick((dt) => {
    if (glide) {
      glide.t = Math.min(1, glide.t + dt / glide.duration);
      const e = 1 - Math.pow(1 - glide.t, 4);
      window.scrollTo(0, glide.from + (glide.to - glide.from) * e);
      if (glide.t >= 1) glide = null;
    } else if (driving) {
      current += (target - current) * (1 - Math.exp(-dt * 13));
      if (Math.abs(target - current) < 0.4) {
        current = target;
        driving = false;
      }
      window.scrollTo(0, current);
    }
    const y = window.scrollY;
    const v = (y - previous) / Math.max(dt, 0.001);
    previous = y;
    scroll.y = y;
    scroll.velocity += (v - scroll.velocity) * (1 - Math.exp(-dt * 9));
    scroll.max = maxScroll();
    scroll.progress = clamp(y / scroll.max);

    const k = 1 - Math.exp(-dt * 4.5);
    const px = pointer.sx;
    const py = pointer.sy;
    pointer.sx += (pointer.x - pointer.sx) * k;
    pointer.sy += (pointer.y - pointer.sy) * k;
    pointer.vx = pointer.sx - px;
    pointer.vy = pointer.sy - py;
  }, PRIORITY.scroll);

  return () => {
    stop();
    window.removeEventListener('pointermove', move);
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('touchstart', stopGlide);
    window.removeEventListener('keydown', keys);
  };
}
