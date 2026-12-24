import { useEffect, useRef, type ReactNode } from 'react';
import { onTick } from '../engine/ticker';
import { Spring, SPRINGS } from '../engine/spring';

/** Pulls its child toward the pointer, on a spring. */
export function Magnetic({ children, pull = 0.28, reach = 26, className = '' }: { children: ReactNode; pull?: number; reach?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const x = new Spring(0, SPRINGS.snappy);
    const y = new Spring(0, SPRINGS.snappy);
    let stop: (() => void) | null = null;
    let near = false;
    const frame = (dt: number) => {
      const a = x.step(dt);
      const b = y.step(dt);
      el.style.transform = `translate3d(${x.value.toFixed(2)}px, ${y.value.toFixed(2)}px, 0)`;
      if (!a && !b) {
        stop?.();
        stop = null;
      }
    };
    const wake = () => {
      if (!stop) stop = onTick(frame);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2 - x.value;
      const cy = r.top + r.height / 2 - y.value;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const inside = Math.abs(dx) < r.width / 2 + reach && Math.abs(dy) < r.height / 2 + reach;
      if (inside) {
        near = true;
        x.target = dx * pull;
        y.target = dy * pull;
        wake();
      } else if (near) {
        near = false;
        x.target = 0;
        y.target = 0;
        wake();
      }
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      stop?.();
    };
  }, [pull, reach]);
  return <span ref={ref} className={`magnetic ${className}`}>{children}</span>;
}
