import { useEffect, useRef } from 'react';
import { onTick } from '../engine/ticker';
import { motion } from '../engine/ticker';
import { bone, metal, sig } from '../engine/theme';
import { collection, config, history, MODEL, ms, SAMPLES, stats } from '../jvm/service';

/** Fits a canvas to its box at the screen's own resolution. */
function fit(cv: HTMLCanvasElement) {
  const d = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const x = cv.getContext('2d')!;
  x.setTransform(d, 0, 0, d, 0, 0);
  x.clearRect(0, 0, w, h);
  return { x, w, h };
}

/** In the top bar: how much the simulated service has done since you opened the page, and its heartbeat. */
export function Pulse() {
  const count = useRef<HTMLElement>(null);
  const tail = useRef<HTMLElement>(null);
  const line = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let served = 0, wait = 0;
    return onTick((dt) => {
      served += stats.served * dt;
      if ((wait += dt) < (motion.reduced ? 1 : 0.066)) return;
      wait = 0;
      if (count.current!.offsetParent) count.current!.textContent = Math.floor(served).toLocaleString('en-US');
      if (tail.current!.offsetParent) tail.current!.textContent = ms(stats.p99);
      const cv = line.current!;
      if (!cv.offsetParent) return;
      const { x, w, h } = fit(cv), n = 90;
      let hi = 24;
      for (let i = 0; i < n; i++) hi = Math.max(hi, history.p99[(history.head - 1 - i + SAMPLES * 2) % SAMPLES]);
      x.lineWidth = 1.6; x.strokeStyle = sig(); x.beginPath();
      for (let i = 0; i < n; i++) { const k = (history.head - n + i + SAMPLES * 2) % SAMPLES, beat = history.pause[k] > 0.5 ? 0.45 : 0; x.lineTo((i / (n - 1)) * (w - 4), h - 3 - Math.min(1, history.p99[k] / hi * 0.5 + beat) * (h - 6)); }
      x.stroke(); x.fillStyle = sig(); x.fillRect(w - 5, h - 5 - Math.min(1, (stats.p99 / hi) * 0.5) * (h - 6), 4, 4);
    });
  }, []);
  return (
    <p className="pulse-line" title="A simulated Java service runs this page. These are its live figures.">
      <span className="since"><b ref={count}>0</b> requests since you arrived</span>
      <canvas ref={line} aria-hidden="true" />
      <b ref={tail} className="tail">0 ms</b>
    </p>
  );
}

interface Pay { y: number; v: number; s: number; x: number }

/** The two long edges. On the left, the service's memory filling up and being swept. On the right, money going out and coming in, meeting in the middle. */
export function Edges({ go }: { go: (id: string) => void }) {
  const heap = useRef<HTMLCanvasElement>(null);
  const book = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let wait = 0, pays: Pay[] = [], next = 0, flash = 0;
    return onTick((dt) => {
      const a = heap.current!, b = book.current!;
      if (!a.offsetParent && !a.clientHeight) return;
      if (!motion.reduced) {
        next -= dt;
        if (next <= 0) { const load = Math.min(1, config.rps / MODEL.heapMb / 24), v = 0.3 + Math.random() * 0.14, s = 3 + Math.random() * 7, x = Math.random(); next = 0.62 - 0.42 * load; pays.push({ y: 0, v, s, x }); }
        for (const p of pays) p.y += p.v * dt;
        if (pays.some((p) => p.y >= 0.5)) { flash = 1; pays = pays.filter((p) => p.y < 0.5); }
        flash = Math.max(0, flash - dt * 2.2);
      }
      if ((wait += dt) < 0.033) return;
      wait = 0;
      {
        const { x, w, h } = fit(a), step = 9, n = Math.floor(h / step), per = MODEL.heapMb / n, old = stats.old / per, kept = stats.survivor / per, young = stats.eden / per, sweep = collection.wave < 1 ? collection.wave : -1;
        for (let i = 0; i < n; i++) {
          const y = h - (i + 1) * step + 2, inOld = i < old, inKept = !inOld && i < old + kept, inYoung = !inOld && !inKept && i < old + kept + young;
          const near = sweep >= 0 ? Math.max(0, 1 - Math.abs((i - old) / Math.max(1, n - old) - sweep) * 9) : 0;
          x.fillStyle = inOld ? metal(0.6) : inKept ? bone(0.9) : inYoung ? sig(0.95) : bone(0.07);
          x.fillRect(w / 2 - 5, y, 10, step - 3);
          if (near > 0) { x.fillStyle = sig(near); x.fillRect(0, y, w, step - 3); }
        }
      }
      {
        const { x, w, h } = fit(b), m = h / 2;
        x.fillStyle = bone(0.1); x.fillRect(w / 2, 0, 1, h);
        for (const p of pays) { const px = w / 2 - 1 + (p.x - 0.5) * 8, y = p.y * h; x.fillStyle = sig(0.95); x.fillRect(px, y - p.s * 2.4, 2.5, p.s * 2.4); x.fillStyle = bone(0.9); x.fillRect(px, h - y, 2.5, p.s * 2.4); }
        x.fillStyle = sig(flash); x.fillRect(0, m - 1, w, 2); x.fillStyle = bone(1); x.fillRect(w / 2 - 3, m - 3, 7, 7);
      }
    });
  }, []);
  return (
    <>
      <button type="button" className="edge-l" aria-label="Java memory, live. Go to garbage collection." title="Java memory, live: new objects fill up, a collection sweeps them" onClick={() => go('craft')}><canvas ref={heap} aria-hidden="true" /><span aria-hidden="true">Memory</span></button>
      <div className="edge-r" aria-hidden="true" title="Money out and money in, always meeting"><span>Out</span><canvas ref={book} /><span>In</span></div>
    </>
  );
}
