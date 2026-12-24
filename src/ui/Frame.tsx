import { useEffect, useRef, useState } from 'react';
import { FloatingGlass } from '../glass/FloatingGlass';
import { frameState, onTick } from '../engine/ticker';
import { scroll } from '../engine/input';
import { Spring } from '../engine/spring';
import { FULL_NAME, PROFILE_DATA as P } from '../profile';
import { useOptics } from './useOptics';
import { useSound } from './useSound';
import { useVisitor } from './useMedia';
import { SECTIONS, useApp } from './app';
import { Clock } from './Clock';
import { Scramble } from './Scramble';
import { VizCanvas } from './VizCanvas';
import { createFrames } from '../viz/frames';

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** Writes a value straight to the DOM a few times a second. */
function Live({ read }: { read: () => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const get = useRef(read);
  get.current = read;
  useEffect(() => {
    let wait = 0;
    return onTick((dt) => {
      wait -= dt;
      if (wait > 0 || !ref.current) return;
      wait = 0.12;
      const next = get.current();
      if (ref.current.textContent !== next) ref.current.textContent = next;
    });
  }, []);
  // Rewritten many times a second, so what the ready-made HTML said does not matter.
  return <span ref={ref} suppressHydrationWarning>{read()}</span>;
}

/**
 * The perimeter. Index along the top, instruments along the bottom, a scroll ruler down each
 * side. It frames the page the way a drawing sheet frames a drawing.
 */
export function Frame({ open }: { open?: string }) {
  const app = useApp();
  const { ambient } = useOptics();
  const sound = useSound();
  const mac = useVisitor(isMac, false);
  const [active, setActive] = useState(0);
  const nav = useRef<HTMLElement>(null);
  const beam = useRef<HTMLElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const carriage = useRef<HTMLDivElement>(null);
  const laser = useRef<HTMLElement>(null);

  useEffect(() => {
    const bar = nav.current;
    const line = beam.current;
    if (!bar || !line) return;
    const cells = [...bar.querySelectorAll<HTMLElement>('button')];
    const sections = SECTIONS.map((s) => document.getElementById(s.id));
    const left = new Spring(0, { stiffness: 190, damping: 24, mass: 1 });
    const right = new Spring(0, { stiffness: 320, damping: 28, mass: 1 });
    const level = new Spring(0, { stiffness: 160, damping: 22, mass: 1 });
    let current = -1;
    return onTick((dt) => {
      const mark = window.innerHeight * 0.45;
      let index = 0;
      sections.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= mark) index = i;
      });
      if (scroll.progress > 0.997) index = sections.length - 1;
      if (index !== current) {
        current = index;
        setActive(index);
      }
      const cell = cells[index];
      left.target = cell.offsetLeft;
      right.target = cell.offsetLeft + cell.offsetWidth;
      const a = left.step(dt);
      const b = right.step(dt);
      if (a || b) line.style.transform = `translate3d(${left.value.toFixed(1)}px,0,0) scaleX(${Math.max(0, right.value - left.value).toFixed(1)})`;

      level.target = scroll.progress;
      if (level.step(dt)) {
        const p = level.value;
        if (laser.current) laser.current.style.transform = `scaleY(${p.toFixed(4)})`;
        if (carriage.current && ruler.current) carriage.current.style.transform = `translate3d(0, ${(p * ruler.current.clientHeight).toFixed(1)}px, 0)`;
      }
    });
  }, []);

  const light = ambient > 0.8 ? '100' : ambient > 0.3 ? '045' : '000';
  return (
    <div className="frame">
      <FloatingGlass as="header" className="rail rail-t" rail bevel={7} thickness={18}>
        <button type="button" className="brand" onClick={() => app.go('home')} aria-label={`${FULL_NAME}, back to the start`}>
          <i className="sig-block" aria-hidden="true" />{FULL_NAME}
        </button>
        <nav ref={nav} aria-label="Sections" data-arrows>
          {SECTIONS.map((s, i) => (
            <button key={s.id} type="button" aria-label={s.label} aria-current={active === i ? 'true' : undefined} onClick={() => app.go(s.id)}>
              <span className="full"><Scramble on="hover" text={`[${s.n} // ${s.label.toUpperCase()}]`} seconds={0.45} /></span>
              <span className="short" aria-hidden="true">{s.n}</span>
            </button>
          ))}
          <i ref={beam} className="beam" aria-hidden="true" />
        </nav>
        <p className="open-to" title={P.availability.detail}><i className="pulse" aria-hidden="true" />{P.availability.label}</p>
        <button type="button" className="menu-key" aria-haspopup="dialog" aria-expanded={open === 'menu'} onClick={app.openMenu}>[Menu]</button>
        <button type="button" className="cmd" aria-label="Open the command line" aria-haspopup="dialog" aria-expanded={open === 'palette'} aria-keyshortcuts="Meta+K Control+K" onClick={app.openPalette}><span className="with-keys">{mac ? '[⌘K]' : '[Ctrl K]'}</span><span className="with-touch">[&gt;_]</span></button>
      </FloatingGlass>

      <div className="rail-l" ref={ruler} aria-hidden="true">
        <i ref={laser} className="laser" />
        <div ref={carriage} className="carriage"><Live read={() => String(Math.round(scroll.progress * 100)).padStart(3, '0')} /></div>
      </div>
      <div className="rail-r" aria-hidden="true"><span>{P.role} / {P.company}</span><span>{SECTIONS[active].n}/{SECTIONS[SECTIONS.length - 1].n}</span></div>

      <FloatingGlass as="footer" className="rail rail-b" rail bevel={7} thickness={18}>
        <span className="wide">{P.coordinates}</span>
        <span className="clock"><Clock /></span>
        <span className="wide speed">Scroll <Live read={() => `${scroll.velocity < -1 ? '-' : '+'}${String(Math.min(9999, Math.abs(Math.round(scroll.velocity)))).padStart(4, '0')}`} /> px/s</span>
        <span className="telemetry"><span className="wide">Frame</span><VizCanvas create={createFrames} label="Live waveform of this page's frame times" /><Live read={() => `${frameState.average.toFixed(1)} ms`} /></span>
        <button type="button" onClick={app.cycleAmbient} aria-label={`Background light at ${Number(light)} percent. Change it.`}>{`[LIGHT ${light}]`}</button>
        <button type="button" onClick={app.toggleSound} aria-label="Sound" aria-pressed={sound}>{`[SOUND ${sound ? 'ON' : 'OFF'}]`}</button>
      </FloatingGlass>
    </div>
  );
}
