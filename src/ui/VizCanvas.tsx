import { useEffect, useRef } from 'react';
import { motion, onResize, onTick, PRIORITY } from '../engine/ticker';
import { grid } from '../engine/grid';
import { whileSeen } from '../engine/sight';
import { whenIdle } from '../engine/idle';

export interface VizPointer {
  x: number;
  y: number;
  inside: boolean;
  down: boolean;
}

export interface Viz {
  frame(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number, p: VizPointer): void;
  click?(x: number, y: number, w: number, h: number): void;
  cursor?(x: number, y: number, w: number, h: number): string;
}

interface VizCanvasProps {
  /** Must be stable (module-level or memoised). */
  create: () => Viz;
  label: string;
  className?: string;
  /** Lets touch users drag inside the canvas without scrolling the page. */
  drags?: boolean;
  /** For drawings of shared state: with reduced motion on, they redraw when it changes. */
  subscribe?: (fn: () => void) => () => void;
  /** The drawing has its own pointer, so the page reticle steps aside. */
  ownCursor?: boolean;
}

/** Canvas host: handles pixel ratio, visibility, pointer, reduced motion and clean-up. */
export function VizCanvas({ create, label, className = '', drags = false, ownCursor = false, subscribe }: VizCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    let viz: Viz | null = null;
    const pointer: VizPointer = { x: 0, y: 0, inside: false, down: false };
    let w = 0;
    let h = 0;
    let stop: (() => void) | null = null;
    let clock = 0;

    const draw = (dt: number) => {
      if (!w || !h || !ctx || !viz) return;
      ctx.clearRect(0, 0, w, h);
      viz.frame(ctx, w, h, clock, dt, pointer);
    };
    const still = () => {
      // Reduced motion: advance quietly to a representative moment, then hold.
      for (let i = 0; i < 150; i++) {
        clock += 1 / 30;
        draw(1 / 30);
      }
    };
    const size = () => {
      if (!canvas.isConnected || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Drawings are written in design pixels, like the stylesheet.
      w = canvas.clientWidth / grid.unit;
      h = canvas.clientHeight / grid.unit;
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      ctx.setTransform(dpr * grid.unit, 0, 0, dpr * grid.unit, 0, 0);
      draw(0);
    };
    const ro = onResize(size);
    /** Set up in spare time after the page is on the screen, or the moment it is about to be seen. */
    const open = () => {
      cancel();
      if (viz) return;
      ctx = canvas.getContext('2d');
      viz = create();
      ro.observe(canvas);
      size();
    };
    const cancel = whenIdle(() => open());

    let settled = false;
    const unsee = whileSeen(canvas, (seen) => {
      stop?.();
      stop = null;
      if (!seen) return;
      open();
      if (motion.reduced) {
        if (!settled) still();
        settled = true;
        return;
      }
      stop = onTick((dt) => {
        clock += dt;
        draw(dt);
      }, PRIORITY.viz);
    }, { rootMargin: '60px' });

    const unsubscribe = subscribe?.(() => {
      if (motion.reduced && settled) draw(1 / 60);
    });

    const place = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * w;
      pointer.y = ((e.clientY - r.top) / r.height) * h;
    };
    const move = (e: PointerEvent) => {
      place(e);
      pointer.inside = true;
      if (viz?.cursor) canvas.style.cursor = viz.cursor(pointer.x, pointer.y, w, h);
      if (motion.reduced) draw(1 / 60);
    };
    const leave = (e: PointerEvent) => {
      // A finger lifting is not a pointer leaving: what you tapped stays picked.
      if (e.pointerType === 'touch' && e.type === 'pointerleave') {
        pointer.down = false;
        return;
      }
      pointer.inside = false;
      pointer.down = false;
      if (motion.reduced) draw(1 / 60);
    };
    const down = (e: PointerEvent) => {
      place(e);
      pointer.inside = true;
      pointer.down = true;
    };
    const up = () => (pointer.down = false);
    const click = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      viz?.click?.(((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h, w, h);
      if (motion.reduced) still();
    };
    canvas.addEventListener('pointermove', move);
    const elsewhere = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && e.target !== canvas && pointer.inside) {
        pointer.inside = false;
        if (motion.reduced) draw(1 / 60);
      }
    };
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('pointercancel', leave);
    window.addEventListener('pointerdown', elsewhere, { passive: true });
    canvas.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    canvas.addEventListener('click', click);
    return () => {
      cancel();
      stop?.();
      unsubscribe?.();
      ro.disconnect();
      unsee();
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('pointercancel', leave);
      window.removeEventListener('pointerdown', elsewhere);
      canvas.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      canvas.removeEventListener('click', click);
    };
  }, [create, subscribe]);
  return <canvas ref={ref} className={`viz ${className}`} role="img" aria-label={label} data-own-cursor={ownCursor || undefined} style={drags ? { touchAction: 'pan-y' } : undefined} />;
}
