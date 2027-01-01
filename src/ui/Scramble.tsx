import { useEffect, useRef } from 'react';
import { onceSeen } from '../engine/sight';
import { motion, onTick } from '../engine/ticker';

const GLYPHS = '/\\|_-+=<>[]#%0123456789';
const glyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

/** Resolves `text` left to right out of noise. Returns a cancel function. */
function decode(el: HTMLElement, text: string, seconds: number): () => void {
  // Timed by the clock, so a slow frame never leaves a figure half decoded.
  const start = performance.now();
  let flip = 0;
  const stop = onTick((dt) => {
    const t = (performance.now() - start) / 1000 / (seconds * 0.7);
    flip += dt;
    if (t >= 1) {
      el.textContent = text;
      stop();
      return;
    }
    if (flip < 0.035) return;
    flip = 0;
    const settled = Math.floor(t * (text.length + 1));
    let out = text.slice(0, settled);
    for (let i = settled; i < text.length; i++) out += text[i] === ' ' ? ' ' : glyph();
    el.textContent = out;
  });
  return () => {
    stop();
    el.textContent = text;
  };
}

interface ScrambleProps {
  text: string;
  /** Decodes on first view, on hover or focus of the nearest link or button, or both. */
  on?: 'view' | 'hover' | 'both';
  seconds?: number;
  className?: string;
}

/** Monospace text that decodes itself. Screen readers get the plain words. */
export function Scramble({ text, on = 'both', seconds = 0.55, className = '' }: ScrambleProps) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || motion.reduced) return;
    let cancel: (() => void) | null = null;
    const run = () => {
      cancel?.();
      cancel = decode(el, text, seconds);
    };
    const host = on === 'view' ? null : el.closest('a, button');
    host?.addEventListener('pointerenter', run);
    host?.addEventListener('focus', run);
    const unsee = on === 'hover' ? undefined : onceSeen(el, run);
    return () => {
      host?.removeEventListener('pointerenter', run);
      host?.removeEventListener('focus', run);
      unsee?.();
      cancel?.();
    };
  }, [text, on, seconds]);
  return <span className={`scramble ${className}`}><span ref={ref} aria-hidden="true">{text}</span><span className="sr">{text}</span></span>;
}
