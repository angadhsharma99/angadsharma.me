import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { addWord, stageStats, type StageWord } from '../engine/stage';
import { onceSeen } from '../engine/sight';
import { motion, onResize, onTick } from '../engine/ticker';

const TONES = {
  bone: [0.949, 0.941, 0.918],
  steel: [0.2, 0.204, 0.216],
  ghost: [0.082, 0.082, 0.09],
} as const;

/**
 * Set widths of the words used on the page, in em, so each has its final size in the very first
 * paint and nothing moves when the font arrives. A word that is not listed here is measured instead.
 */
const WIDTHS: Record<string, number> = {
  ANGAD: 2.482, SHARMA: 3.137, 'ANGAD SHARMA': 5.839, TRAJECTORY: 4.5245, JPMORGANCHASE: 6.4855, SYSTEMS: 3.459, BEND: 1.9185, LIGHT: 2.029,
};

interface StageTypeProps {
  text: string;
  className?: string;
  alpha?: number;
  tone?: keyof typeof TONES;
  /** How far fast scrolling leans it. */
  sway?: number;
  lit?: number;
  parallax?: number;
  /** Seconds before it arrives, once in view. */
  delay?: number;
  /** Scales the type so the word spans its parent edge to edge. */
  fit?: boolean;
  /** Letter spacing in em, for words that open the page. Plain CSS shows them if the stage is slow to start. */
  opening?: number;
  decorative?: boolean;
  style?: CSSProperties;
}

/** Seconds for loose light to become a word, and ms after which CSS has shown it instead. See `.opening`. */
const SETTLES = 1.45;
const LATE = 1700;

/** Close to cubic-bezier(.19, 1, .22, 1). */
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/**
 * A word that lives inside the WebGL scene, so the glass can bend it. The HTML text stays in
 * place, transparent, for selection and screen readers, and shows normally without WebGL.
 */
export function StageType({
  text, className = '', alpha = 1, tone = 'bone', sway = 1, lit = 0.35, parallax = 0, delay = 0, fit = false, opening, decorative = false, style,
}: StageTypeProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const word = useRef<StageWord | null>(null);
  const known = WIDTHS[text];

  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent || !fit || known) return;
    const size = () => {
      el.style.fontSize = '100px';
      const next = (parent.clientWidth / el.offsetWidth) * 100;
      el.style.fontSize = `${next}px`;
      if (word.current) word.current.dirty = true;
    };
    size();
    document.fonts.ready.then(size);
    const ro = onResize(size);
    ro.observe(parent);
    return () => ro.disconnect();
  }, [fit, text, known]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w: StageWord = { el, text, alpha, lit, parallax, tone: TONES[tone], sway, reveal: motion.reduced ? 1 : 0, loose: tone !== 'ghost', opens: opening !== undefined, dirty: true, visible: true };
    word.current = w;
    const remove = addWord(w);
    let stop: (() => void) | null = null;
    const unsee = onceSeen(el, () => {
      if (w.reveal >= 1) return;
      const lasts = w.loose ? SETTLES : 0.85;
      let t = -delay;
      let shown = 0;
      stop = onTick((dt) => {
        // Nobody sees the light before the stage is up. If plain CSS has already shown the word, leave it be.
        if (!stageStats.supported) {
          const running = el.getAnimations?.()[0]?.currentTime;
          if (typeof running === 'number') shown = running;
          return;
        }
        if (shown > LATE) t = lasts;
        t += dt;
        const p = Math.min(1, Math.max(0, t / lasts));
        w.reveal = w.loose ? 1 - (1 - p) ** 1.7 : easeOutExpo(p);
        if (t >= lasts) {
          w.reveal = 1;
          stop?.();
        }
      });
    });
    const ro = onResize(() => (w.dirty = true));
    ro.observe(el);
    return () => {
      stop?.();
      unsee();
      ro.disconnect();
      remove();
      word.current = null;
    };
  }, [text, alpha, tone, sway, lit, parallax, delay]);

  const size: CSSProperties = !known ? {} : fit ? { fontSize: `calc(100cqi / ${known})` } : opening === undefined ? {} : { width: `${(known + text.length * opening).toFixed(4)}em`, animationDelay: `${1.6 + delay}s` };
  return (
    <span ref={ref} className={`stage-type${known && (fit || opening !== undefined) ? ' set' : ''}${opening === undefined ? '' : ' opening'} ${className}`} style={{ ...size, ...style, '--type-tone': `rgb(${TONES[tone].map((c) => Math.round(c * 255)).join(' ')} / ${alpha})` } as CSSProperties} aria-hidden={decorative || undefined}>
      {text}
    </span>
  );
}
