import { useEffect, useRef, useState } from 'react';
import { FloatingGlass } from '../glass/FloatingGlass';
import { onTick } from '../engine/ticker';
import { scroll } from '../engine/input';
import { Spring } from '../engine/spring';
import { FULL_NAME, PROFILE_DATA as P } from '../profile';
import { useSound } from './useSound';
import { useVisitor } from './useMedia';
import { SECTIONS, useApp } from './app';
import { Reel } from './Reel';
import { Edges, Pulse } from './Edges';

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * The frame: where things are along the top, and the whole page as a strip of film along the bottom.
 */
export function Frame({ open }: { open?: string }) {
  const app = useApp();
  const sound = useSound();
  const mac = useVisitor(isMac, false);
  const [active, setActive] = useState(0);
  const nav = useRef<HTMLElement>(null);
  const beam = useRef<HTMLElement>(null);

  useEffect(() => {
    const bar = nav.current;
    const line = beam.current;
    if (!bar || !line) return;
    const cells = [...bar.querySelectorAll<HTMLElement>('button')];
    const sections = SECTIONS.map((s) => document.getElementById(s.id));
    const left = new Spring(0, { stiffness: 346, damping: 32.4, mass: 1 });
    const right = new Spring(0, { stiffness: 582, damping: 37.8, mass: 1 });
    // The simulated service sits between the current job and the work, and belongs to neither.
    const demo = document.getElementById('mesh');
    const job = SECTIONS.findIndex((x) => x.id === 'now');
    let current = -2;
    return onTick((dt) => {
      const mark = window.innerHeight * 0.45;
      let index = 0;
      sections.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= mark) index = i;
      });
      if (index === job && demo && demo.getBoundingClientRect().top <= mark) index = -1;
      if (scroll.progress > 0.997) index = sections.length - 1;
      if (index !== current) {
        current = index;
        setActive(index);
      }
      const cell = cells[index < 0 ? job + 1 : index];
      left.target = cell.offsetLeft;
      right.target = cell.offsetLeft + (index < 0 ? 0 : cell.offsetWidth);
      const a = left.step(dt);
      const b = right.step(dt);
      if (a || b) line.style.transform = `translate3d(${left.value.toFixed(1)}px,0,0) scaleX(${Math.max(0, right.value - left.value).toFixed(1)})`;
    });
  }, []);

  return (
    <div className="frame">
      <FloatingGlass as="header" className="rail rail-t" rail bevel={7} thickness={18}>
        <button type="button" className="brand" onClick={() => app.go('home')} aria-label={`${FULL_NAME}, back to the start`}>
          <i className="sig-block" aria-hidden="true" />{FULL_NAME}
        </button>
        <nav ref={nav} aria-label="Sections" data-arrows>
          {SECTIONS.map((s, i) => (
            <button key={s.id} type="button" aria-label={s.label} aria-current={active === i ? 'true' : undefined} onClick={() => app.go(s.id)}>
              <span className="full">{s.label}</span>
              <span className="short" aria-hidden="true">{s.n}</span>
            </button>
          ))}
          <i ref={beam} className="beam" aria-hidden="true" />
        </nav>
        <Pulse />
        <p className="open-to" title={P.availability.detail}><i className="pulse" aria-hidden="true" />{P.availability.label}</p>
        <button type="button" className="sky" onClick={app.toggleSound} aria-label="Sound" aria-pressed={sound}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3" /></svg></button>
        <button type="button" className="menu-key" aria-haspopup="dialog" aria-expanded={open === 'menu'} onClick={app.openMenu}>Menu</button>
        <button type="button" className="cmd" aria-haspopup="dialog" aria-expanded={open === 'palette'} aria-keyshortcuts="Meta+K Control+K" onClick={app.openPalette}><span className="with-keys">Search<kbd aria-hidden="true">{mac ? '⌘K' : 'Ctrl K'}</kbd></span><span className="with-touch">Search</span></button>
      </FloatingGlass>

      <Edges go={app.go} />
      <Reel go={app.go} />
    </div>
  );
}
