import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { addPane, type Pane } from '../engine/stage';
import type { Cut } from '../engine/lensmap';
import { onTick } from '../engine/ticker';
import { Spring, SPRINGS } from '../engine/spring';

interface GlassProps {
  children?: ReactNode;
  className?: string;
  /** Maximum tilt in degrees. 0 keeps the slab flat. */
  tilt?: number;
  /** Corners cut at 45°, in design px: top left, top right, bottom right, bottom left. */
  cut?: Cut;
  bevel?: number;
  thickness?: number;
  /** Multiplier on the global frost setting. */
  frost?: number;
  /** 0–1: how much light comes through. This is smoked glass, so it stays low under text. */
  body?: number;
  style?: CSSProperties;
  /** Gives a parent direct access to the slab, to fade or turn it without re-rendering. */
  paneRef?: RefObject<Pane | null>;
}

const NO_CUT: Cut = [0, 0, 0, 0];
export const cutVars = (cut: Cut) => ({ '--tl': `${cut[0] / 16}rem`, '--tr': `${cut[1] / 16}rem`, '--br': `${cut[2] / 16}rem`, '--bl': `${cut[3] / 16}rem` }) as CSSProperties;

/**
 * A slab of smoked crystal that belongs to the page. The stage draws the optics. This element
 * holds the content, the hard one-pixel edge and the pointer springs.
 */
export function Glass({
  children, className = '', tilt = 0, cut = NO_CUT, bevel = 11, thickness = 44, frost = 1, body = 0.4, style, paneRef,
}: GlassProps) {
  const slot = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const [tl, tr, br, bl] = cut;

  useEffect(() => {
    const el = slot.current;
    const inner = face.current;
    if (!el || !inner) return;

    const pane: Pane = {
      el, cut: [tl, tr, br, bl], bevel, thickness, frost, body,
      tiltX: 0, tiltY: 0, warpY: 0, opacity: 1, visible: true,
    };
    if (paneRef) paneRef.current = pane;
    const removePane = addPane(pane);

    const rx = new Spring(0, SPRINGS.glass);
    const ry = new Spring(0, SPRINGS.glass);
    let stop: (() => void) | null = null;
    const frame = (dt: number) => {
      const a = rx.step(dt);
      const b = ry.step(dt);
      pane.tiltX = (rx.value * Math.PI) / 180;
      pane.tiltY = (ry.value * Math.PI) / 180;
      inner.style.setProperty('--tilt-x', `${rx.value.toFixed(3)}deg`);
      inner.style.setProperty('--tilt-y', `${ry.value.toFixed(3)}deg`);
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
      rx.target = (0.5 - (e.clientY - r.top) / r.height) * 2 * tilt;
      ry.target = ((e.clientX - r.left) / r.width - 0.5) * 2 * tilt;
      wake();
    };
    const leave = () => {
      rx.target = 0;
      ry.target = 0;
      wake();
    };
    if (tilt) {
      el.addEventListener('pointermove', move, { passive: true });
      el.addEventListener('pointerleave', leave);
    }
    return () => {
      stop?.();
      removePane();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      if (paneRef) paneRef.current = null;
    };
  }, [tilt, tl, tr, br, bl, bevel, thickness, frost, body, paneRef]);

  return (
    <div ref={slot} className={`glass-slot ${className}`} style={style}>
      <div ref={face} className={`glass${tilt || paneRef ? ' turns' : ''}`} style={cutVars(cut)}>
        <i className="edge" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
