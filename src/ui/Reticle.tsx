import { Fragment, useEffect, useMemo, useRef } from 'react';
import { motion, onTick, PRIORITY } from '../engine/ticker';
import { pointer } from '../engine/input';
import { Spring } from '../engine/spring';
import { canRefractBackdrop, inspectionMap, type Cut } from '../engine/lensmap';
import { optics } from '../engine/optics';
import { CHANNELS } from '../glass/FloatingGlass';
import { cutVars } from '../glass/Glass';
import { grid } from '../engine/grid';
import { useMedia } from './useMedia';

const TARGETS = 'a, button, [role=option], [role=button], input';
/** Design px. */
const LENS_SIZE = 176;
const CUT: Cut = [0, 34, 0, 34];
const PULL = { stiffness: 546, damping: 33.8, mass: 1 };

/**
 * Drafting reticle in place of the arrow. The cross sits exactly on the pointer. Four brackets
 * trail it on springs, lock on to whatever can be pressed, and open into a crystal inspection
 * lens over project drawings.
 */
export function Reticle() {
  // Phones and tablets have no cursor to replace.
  return useMedia('(any-hover: hover) and (any-pointer: fine)') ? <Cursor /> : null;
}

function Cursor() {
  const k = grid.unit;
  const LENS = LENS_SIZE * k;
  const root = useRef<HTMLDivElement>(null);
  const cross = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const cue = useRef<HTMLSpanElement>(null);
  const map = useMemo(() => (canRefractBackdrop ? inspectionMap(LENS, [0, 34 * k, 0, 34 * k], 15 * k, 1.75) : null), [LENS, k]);

  useEffect(() => {
    const el = root.current;
    if (!el || !cross.current || !lens.current || !cue.current) return;
    const fine = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
    const html = document.documentElement;
    const corners = [...el.querySelectorAll<HTMLElement>('.bracket')];
    const left = new Spring(pointer.x, PULL);
    const right = new Spring(pointer.x, PULL);
    const top = new Spring(pointer.y, PULL);
    const bottom = new Spring(pointer.y, PULL);
    const open = new Spring(0, { stiffness: 437, damping: 32.4, mass: 1 });
    let over: Element | null = null;
    let inspecting = false;
    let own = false;
    let pressed = false;
    let present = false;
    let label = '';

    const look = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        present = false;
        return;
      }
      if (!present) {
        present = true;
        for (const s of [left, right]) s.set(e.clientX);
        for (const s of [top, bottom]) s.set(e.clientY);
      }
      const t = e.target as Element;
      own = !!t.closest?.('[data-own-cursor]');
      over = own ? null : (t.closest?.(TARGETS) ?? null);
      inspecting = !own && !over && !!t.closest?.('[data-inspect]');
      const next = over?.closest('[data-cue]')?.getAttribute('data-cue') ?? (inspecting ? 'Inspect' : '');
      if (next !== label) {
        label = next;
        cue.current!.textContent = next;
      }
    };
    const gone = () => (present = false);
    const down = (e: PointerEvent) => {
      pressed = true;
      if (e.pointerType === 'touch') present = false;
    };
    const up = () => (pressed = false);

    const stop = onTick((dt) => {
      const on = fine.matches && present && !motion.reduced;
      html.toggleAttribute('data-reticle', on);
      if (!on) return;
      const { x, y } = pointer;
      cross.current!.style.transform = `translate3d(${x}px, ${y}px, 0)`;

      let l: number, r: number, t: number, b: number;
      const rect = over?.isConnected ? over.getBoundingClientRect() : null;
      if (rect && rect.width < 760 * k && rect.height < 260 * k) {
        const pad = (pressed ? 1 : 6) * k;
        // Locked on, with a little give toward the pointer.
        const gx = (x - (rect.left + rect.width / 2)) * 0.05;
        const gy = (y - (rect.top + rect.height / 2)) * 0.05;
        l = rect.left - pad + gx; r = rect.right + pad + gx; t = rect.top - pad + gy; b = rect.bottom + pad + gy;
      } else {
        const s = inspecting ? LENS / 2 + 7 * k : (pressed ? 10 : 17) * k;
        l = x - s; r = x + s; t = y - s; b = y + s;
      }
      left.target = l; right.target = r; top.target = t; bottom.target = b;
      for (const s of [left, right, top, bottom]) s.step(dt);
      const at = [[left, top], [right, top], [right, bottom], [left, bottom]] as const;
      corners.forEach((c, i) => (c.style.transform = `translate3d(${at[i][0].value.toFixed(1)}px, ${at[i][1].value.toFixed(1)}px, 0)`));
      el.dataset.state = own ? 'away' : rect ? 'lock' : inspecting ? 'inspect' : 'free';
      cue.current!.style.transform = `translate3d(${right.value.toFixed(1)}px, ${bottom.value.toFixed(1)}px, 0)`;

      open.target = inspecting ? 1 : 0;
      open.step(dt);
      const grown = open.value;
      lens.current!.style.visibility = grown > 0.02 ? 'visible' : 'hidden';
      if (grown > 0.02) {
        const cx = (left.value + right.value) / 2;
        const cy = (top.value + bottom.value) / 2;
        lens.current!.style.transform = `translate3d(${(cx - LENS / 2).toFixed(1)}px, ${(cy - LENS / 2).toFixed(1)}px, 0) scale(${grown.toFixed(3)})`;
        lens.current!.querySelectorAll('feDisplacementMap').forEach((n, i) => n.setAttribute('scale', String((map?.scale ?? 0) * (1 + optics.dispersion * 0.07 * (i - 1)))));
      }
    }, PRIORITY.viz + 5);

    document.addEventListener('pointermove', look, { passive: true });
    document.addEventListener('pointerover', look, { passive: true });
    document.addEventListener('pointerdown', down);
    document.addEventListener('pointerup', up);
    html.addEventListener('pointerleave', gone);
    return () => {
      stop();
      html.removeAttribute('data-reticle');
      document.removeEventListener('pointermove', look);
      document.removeEventListener('pointerover', look);
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointerup', up);
      html.removeEventListener('pointerleave', gone);
    };
  }, [map, LENS, k]);

  return (
    <div ref={root} className="reticle" aria-hidden="true">
      {map && (
        <svg className="defs">
          <filter id="reticle-lens" x="0" y="0" width={LENS} height={LENS} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={map.url} x="0" y="0" width={LENS} height={LENS} result="lens" preserveAspectRatio="none" />
            {CHANNELS.map((matrix, i) => (
              <Fragment key={matrix}>
                <feDisplacementMap in="SourceGraphic" in2="lens" scale={map.scale} xChannelSelector="R" yChannelSelector="G" result={`d${i}`} />
                <feColorMatrix in={`d${i}`} type="matrix" values={matrix} result={`c${i}`} />
              </Fragment>
            ))}
            <feBlend in="c0" in2="c1" mode="screen" result="rg" />
            <feBlend in="rg" in2="c2" mode="screen" />
          </filter>
        </svg>
      )}
      <div ref={lens} className="inspect" style={{ width: LENS, height: LENS, ...cutVars(CUT), ...(map ? { backdropFilter: 'url(#reticle-lens)' } : {}) }}>
        <i className="edge" />
      </div>
      <i className="bracket b-tl" /><i className="bracket b-tr" /><i className="bracket b-br" /><i className="bracket b-bl" />
      <span ref={cue} className="cue" />
      <div ref={cross} className="cross"><i /><i /></div>
    </div>
  );
}
