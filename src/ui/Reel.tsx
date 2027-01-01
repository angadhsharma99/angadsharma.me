import { useEffect, useRef } from 'react';
import { onTick } from '../engine/ticker';
import { scroll } from '../engine/input';
import { bone, metal, sig } from '../engine/theme';

const STOPS: [string, string][] = [['home', 'Start'], ['now', 'JPMorganChase'], ['mesh', 'Machine'], ['work', 'Work'], ['career', 'Career'], ['early-builds', 'Early builds'], ['craft', 'Systems'], ['lab', 'Glass'], ['chaos', 'Load test'], ['actuator', 'Console'], ['contact', 'Contact']];

/** The whole site as one strip of film. It shows where you are, and dragging it plays the page. */
export function Reel({ go }: { go: (id: string) => void }) {
  const bar = useRef<HTMLElement>(null);
  const strip = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLElement>(null);
  const title = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = bar.current!, cv = strip.current!, x = cv.getContext('2d')!, links = [...el.querySelectorAll<HTMLAnchorElement>('a')];
    let tops: number[] = [], cells: { x: number; w: number }[] = [], W = 0, H = 0, at = -1, last = -1, drag = false, wait = 0, t = 0;
    const end = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const measure = () => {
      tops = STOPS.map(([id]) => { const s = document.getElementById(id); return s ? s.getBoundingClientRect().top + window.scrollY : 0; });
      const d = Math.min(2, window.devicePixelRatio || 1), box = el.getBoundingClientRect(), all = document.documentElement.scrollHeight;
      links.forEach((l, i) => (l.style.flexGrow = String(Math.sqrt(Math.max(0.02, ((tops[i + 1] ?? all) - tops[i]) / window.innerHeight)))));
      cells = links.map((l) => { const r = l.getBoundingClientRect(); return { x: r.left - box.left, w: r.width }; });
      W = box.width; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); last = -1;
    };
    const from = (i: number) => (i >= tops.length ? end() : Math.min(tops[i], end()));
    const toX = (y: number) => { let i = 0; for (let j = 0; j < tops.length; j++) if (y >= from(j) - 2) i = j; return { i, x: cells[i].x + cells[i].w * Math.min(1, Math.max(0, (y - from(i)) / Math.max(1, from(i + 1) - from(i)))) }; };
    const toY = (p: number) => { let i = 0; for (let j = 0; j < cells.length; j++) if (p >= cells[j].x) i = j; return from(i) + (from(i + 1) - from(i)) * Math.min(1, Math.max(0, (p - cells[i].x) / cells[i].w)); };
    const play = (e: PointerEvent, smooth = false) => window.scrollTo({ top: toY(e.clientX - el.getBoundingClientRect().left), behavior: smooth ? 'smooth' : 'instant' });
    const down = (e: PointerEvent) => { if (e.button) return; drag = true; el.setPointerCapture(e.pointerId); document.documentElement.classList.add('scrubbing'); play(e, true); };
    const move = (e: PointerEvent) => { if (drag && (Math.abs(e.movementX) > 0 || e.pointerType !== 'mouse')) play(e); };
    const up = () => { drag = false; document.documentElement.classList.remove('scrubbing'); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    const ro = new ResizeObserver(measure); ro.observe(document.body); ro.observe(el); measure();
    const stop = onTick((dt) => {
      t += dt; if ((wait += dt) > 2) { wait = 0; const y0 = tops[4]; const s = document.getElementById(STOPS[4][0]); if (s && Math.abs(s.getBoundingClientRect().top + window.scrollY - y0) > 4) measure(); }
      const p = toX(window.scrollY), v = Math.min(1, Math.abs(scroll.velocity) / 4000);
      if (p.i !== at) { at = p.i; links.forEach((l, i) => (i === at ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current'))); title.current!.textContent = STOPS[at][1]; title.current!.style.fontSize = `min(${Math.min(26, 185 / STOPS[at][1].length).toFixed(1)}vw,44svh)`; last = -1; }
      if (Math.abs(p.x - last) < 0.3 && v < 0.01 && !drag) return;
      last = p.x; head.current!.style.transform = `translate3d(${p.x.toFixed(1)}px,0,0)`; x.clearRect(0, 0, W, H);
      const a = cells[0].x, n = Math.floor((cells[cells.length - 1].x + cells[cells.length - 1].w - a) / 5), on = sig(), off = metal(0.45);
      for (let i = 0; i <= n; i++) { const X = a + i * 5, d = X - p.x, h = 4 + 6 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.37 + 1)) + (H - 12) * Math.exp(-(d * d) / (drag ? 5200 : 1400)) * (0.5 + 0.5 * Math.abs(Math.sin(i * 2.3 + t * 2))); x.fillStyle = Math.abs(d) < 2.5 ? bone(1) : X <= p.x ? on : off; x.fillRect(X, H - h, 1.5, h); }
    });
    return () => { stop(); ro.disconnect(); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); up(); };
  }, []);

  return (
    <>
      <p ref={title} className="reel-title" aria-hidden="true" />
      <nav ref={bar} className="reel" aria-label="Jump to a part of the page">
        <canvas ref={strip} aria-hidden="true" />
        {STOPS.map(([id, label]) => (
          <a key={id} href={`#${id}`} draggable={false} onClick={(e) => { e.preventDefault(); if (e.detail === 0) go(id); }}><span>{label}</span></a>
        ))}
        <i ref={head} aria-hidden="true" />
      </nav>
    </>
  );
}
