import {
  Fragment, useId, useLayoutEffect, useRef, useState,
  type CSSProperties, type HTMLAttributes, type ReactNode, type Ref,
} from 'react';
import { canRefractBackdrop, slabMap, type Cut } from '../engine/lensmap';
import { optics, subscribeOptics } from '../engine/optics';
import { peakShift } from '../engine/snell';
import { cutVars } from './Glass';
import { grid, isFramed } from '../engine/grid';
import { whenIdle } from '../engine/idle';
import { onResize } from '../engine/ticker';

interface FloatingGlassProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'header' | 'footer';
  children: ReactNode;
  cut?: Cut;
  bevel?: number;
  /** Optical thickness in px, as in the page glass. */
  thickness?: number;
  blur?: number;
  innerRef?: Ref<HTMLElement>;
  /** Part of the frame: its lens is ground in spare time, and not at all where styles.css keeps the bars plain. */
  rail?: boolean;
}

/** One matrix per channel, for pulling the dispersed image apart and putting it back together. */
export const CHANNELS = [
  '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
  '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
  '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
] as const;

/**
 * Smoked glass that floats over live HTML (frame, command line, dossier, messages). The WebGL
 * stage cannot see that content, so an SVG lens refracts it: one feDisplacementMap per colour
 * channel, each a little stronger than the last.
 */
export function FloatingGlass({
  as: Tag = 'div', children, cut = [0, 0, 0, 0], bevel = 9, thickness = 20, blur = 3, className = '', style, innerRef, rail = false, ...rest
}: FloatingGlassProps) {
  const id = `slab-refraction-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const box = useRef<HTMLElement>(null);
  const filter = useRef<SVGFilterElement>(null);
  const [map, setMap] = useState<{ url: string; w: number; h: number; k: number } | null>(null);
  const [tl, tr, br, bl] = cut;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !canRefractBackdrop) return;
    const measure = () => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      const k = grid.unit;
      if (rail && !isFramed()) setMap(null);
      else if (w && h) setMap((m) => (m && m.w === w && m.h === h ? m : { url: slabMap(w, h, [tl * k, tr * k, br * k, bl * k], bevel * k, thickness * k), w, h, k }));
    };
    const ro = onResize(measure);
    const begin = () => {
      measure();
      ro.observe(el);
    };
    const wait = rail ? whenIdle(begin) : begin();
    return () => {
      wait?.();
      ro.disconnect();
    };
  }, [tl, tr, br, bl, bevel, thickness, rail]);

  useLayoutEffect(() => {
    const apply = () => {
      filter.current?.querySelectorAll('feDisplacementMap').forEach((node, i) => {
        const ior = Math.max(1.0005, optics.ior + optics.dispersion * 0.12 * (i - 1));
        node.setAttribute('scale', (2 * peakShift(bevel, thickness, ior) * (map?.k ?? 1)).toFixed(2));
      });
    };
    apply();
    return subscribeOptics(apply);
  }, [bevel, thickness, map]);

  const refracted: CSSProperties = map
    ? { backdropFilter: `url(#${id}) blur(${blur}px) brightness(.62) contrast(1.08)` }
    : {};

  return (
    <Tag
      {...rest}
      ref={(el: HTMLElement | null) => {
        box.current = el;
        if (typeof innerRef === 'function') innerRef(el);
        else if (innerRef) innerRef.current = el;
      }}
      className={`slab ${className}`}
      style={{ ...cutVars(cut), ...refracted, ...style }}
    >
      {map && (
        <svg className="defs" aria-hidden="true">
          <filter
            ref={filter} id={id} x="0" y="0" width={map.w} height={map.h}
            filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB"
          >
            <feImage href={map.url} x="0" y="0" width={map.w} height={map.h} result="lens" preserveAspectRatio="none" />
            {CHANNELS.map((matrix, i) => (
              <Fragment key={matrix}>
                <feDisplacementMap in="SourceGraphic" in2="lens" scale={0} xChannelSelector="R" yChannelSelector="G" result={`d${i}`} />
                <feColorMatrix in={`d${i}`} type="matrix" values={matrix} result={`c${i}`} />
              </Fragment>
            ))}
            <feBlend in="c0" in2="c1" mode="screen" result="rg" />
            <feBlend in="rg" in2="c2" mode="screen" />
          </filter>
        </svg>
      )}
      <i className="edge" aria-hidden="true" />
      {children}
    </Tag>
  );
}
