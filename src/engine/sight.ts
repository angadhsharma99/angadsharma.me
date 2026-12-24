import { onTick } from './ticker';

/**
 * Tells you when an element comes into view and when it leaves. The browser can hand over several
 * messages at once, after a tab wakes up or a frame gets its size, and only the last one is true.
 */
export function whileSeen(el: Element, change: (seen: boolean) => void, options?: IntersectionObserverInit): () => void {
  const io = new IntersectionObserver((entries) => change(entries[entries.length - 1].isIntersecting), options);
  io.observe(el);
  return () => io.disconnect();
}

/** Runs once, the first time an element is on the screen. Returns a way to call it off. */
export function onceSeen(el: Element, run: () => void, options?: IntersectionObserverInit): () => void {
  let over = false;
  let wait = 0;
  const off = () => {
    over = true;
    io.disconnect();
    stop();
  };
  const go = () => {
    if (over) return;
    off();
    run();
  };
  const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && go(), options);
  io.observe(el);
  // Nothing may stay hidden because a message went missing, so look for yourself once a second.
  const stop = onTick((dt) => {
    wait += dt;
    if (wait < 1) return;
    wait = 0;
    const r = el.getBoundingClientRect();
    if (r.width && r.bottom > 0 && r.top < window.innerHeight * 0.85 && r.right > 0 && r.left < window.innerWidth) go();
  });
  return off;
}
