import type { CSSProperties } from 'react';
import { TOUCH, useMedia } from './useMedia';

interface FaderProps {
  id: string;
  label: string;
  /** Short name engraved above the slot. */
  code: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
}

/**
 * A real range input, so keys and screen readers just work. With a mouse it stands up like a mixing
 * desk. Under a thumb it lies flat: a sideways drag moves it, and a swipe up still scrolls the page.
 */
export function Fader({ id, label, code, min, max, step, value, onChange, format }: FaderProps) {
  const at = (value - min) / (max - min);
  const flat = useMedia(`${TOUCH}, (max-width: 640px)`);
  return (
    <div className={flat ? 'fader flat' : 'fader'} style={{ '--at': at } as CSSProperties}>
      <label htmlFor={id}><b>{code}</b><span>{label}</span></label>
      <div className="slot">
        <i className="ticks" aria-hidden="true" />
        <i className="cap" aria-hidden="true" />
        <input id={id} type="range" min={min} max={max} step={step} value={value} aria-label={label} aria-orientation={flat ? 'horizontal' : 'vertical'}
          aria-valuetext={format(value)} data-cue="Slide" onChange={(e) => onChange(Number(e.target.value))} />
      </div>
      <output htmlFor={id}>{format(value)}</output>
    </div>
  );
}
