import { useEffect, useRef } from 'react';
import { onceSeen } from '../engine/sight';
import { addLeaning } from '../engine/kinetic';
import { motion } from '../engine/ticker';
import { Scramble } from './Scramble';

const words = (text: string) => text.split(' ').filter(Boolean);

interface KineticProps {
  as?: 'h2' | 'h3' | 'p';
  before: string;
  /** Set on a solid slab. */
  accent?: string;
  after?: string;
  className?: string;
}

/** Headline cut into slabs. Each word is uncovered by a hard vertical curtain. */
export function Kinetic({ as: Tag = 'h2', before, accent, after = '', className = '' }: KineticProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (motion.reduced) {
      el.dataset.in = '';
      return;
    }
    const unlean = addLeaning(el);
    const unsee = onceSeen(el, () => (el.dataset.in = ''), { threshold: 0.15 });
    return () => {
      unlean();
      unsee();
    };
  }, []);

  // Closing punctuation stays attached to the word before it.
  const glue = /^[.,?!:;]/.test(after) ? after[0] : '';
  const rest = words(glue ? after.slice(1) : after);
  const parts = [
    ...words(before).map((w) => ({ w, slab: false })),
    ...(accent ? [{ w: accent, slab: true }] : []),
    ...rest.map((w) => ({ w, slab: false })),
  ];
  return (
    <Tag ref={ref} className={`kinetic ${className}`}>
      {parts.map(({ w, slab }, i) => (
        <span key={`${w}${i}`}>
          <span className="cut" style={{ transitionDelay: `${i * 55}ms` }}>
            <span style={{ transitionDelay: `${i * 55}ms` }}>{slab ? <><mark>{w}</mark>{glue}</> : w}</span>
          </span>{i < parts.length - 1 ? ' ' : ''}
        </span>
      ))}
    </Tag>
  );
}

interface DecodeProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

/** A figure that decodes into place. The final value is in the HTML from the start. */
export function Decode({ value, decimals = 0, prefix = '', suffix = '' }: DecodeProps) {
  const text = `${prefix}${value.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`;
  return <Scramble text={text} on="view" seconds={1.1} className="num" />;
}

/** `[01 // WORK]` */
export function Index({ n, label, as: Tag = 'p' }: { n: string; label: string; as?: 'p' | 'h3' }) {
  return <Tag className="index"><Scramble text={`[${n} // ${label.toUpperCase()}]`} on="view" seconds={0.8} /></Tag>;
}
