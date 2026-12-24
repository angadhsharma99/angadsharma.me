/**
 * One requestAnimationFrame loop for the whole site.
 * Everything that moves subscribes here, in priority order, so scroll, springs,
 * canvases and the WebGL stage always describe the same instant.
 */
export type TickFn = (dt: number, time: number) => void;

interface Sub {
  fn: TickFn;
  priority: number;
}

export const PRIORITY = { scroll: 0, motion: 10, viz: 50, stage: 90 } as const;

const subs: Sub[] = [];
let raf = 0;
let last = 0;
let time = 0;

/** Ring buffer of real frame intervals in ms, used by the hero telemetry card. */
export const FRAME_SAMPLES = 160;
export const frameTimes = new Float32Array(FRAME_SAMPLES);
export const frameState = { head: 0, average: 16.7 };

const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
export const motion = { reduced: reducedQuery.matches };
reducedQuery.addEventListener('change', (e) => {
  motion.reduced = e.matches;
});

function loop(now: number) {
  raf = requestAnimationFrame(loop);
  const raw = last ? now - last : 16.7;
  last = now;
  // A hidden tab comes back with a huge gap; that is not a slow frame.
  if (raw < 500) {
    frameTimes[frameState.head] = raw;
    frameState.head = (frameState.head + 1) % FRAME_SAMPLES;
    frameState.average += (raw - frameState.average) * 0.06;
  }
  const dt = Math.min(raw / 1000, 0.05);
  time += dt;
  for (const sub of subs.slice()) sub.fn(dt, time);
}

export function onTick(fn: TickFn, priority: number = PRIORITY.motion): () => void {
  const sub: Sub = { fn, priority };
  const at = subs.findIndex((s) => s.priority > priority);
  if (at === -1) subs.push(sub);
  else subs.splice(at, 0, sub);
  if (!raf) {
    last = 0;
    raf = requestAnimationFrame(loop);
  }
  return () => {
    const i = subs.indexOf(sub);
    if (i !== -1) subs.splice(i, 1);
    if (subs.length === 0 && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}

/**
 * A ResizeObserver that answers on the next frame. Changing sizes inside the callback itself makes
 * the browser report a loop, and several changes in one frame need only one answer.
 */
export function onResize(fn: () => void): ResizeObserver {
  let id = 0;
  return new ResizeObserver(() => {
    if (id) return;
    id = requestAnimationFrame(() => {
      id = 0;
      fn();
    });
  });
}
