import { useEffect, useRef } from 'react';
import { PROFILE_DATA as P, type CaseStudy } from '../profile';
import { Glass } from '../glass/Glass';
import { StageType } from '../glass/StageType';
import { Index, Kinetic } from '../ui/Kinetic';
import { Magnetic } from '../ui/Magnetic';
import { Scramble } from '../ui/Scramble';
import { VizCanvas } from '../ui/VizCanvas';
import { PROJECT_VISUALS } from '../viz/projects';
import { useApp } from '../ui/app';
import { motion, onResize, onTick } from '../engine/ticker';
import { clamp, Spring } from '../engine/spring';
import { scrollToY } from '../engine/input';
import type { Pane } from '../engine/stage';

const FLAGSHIP = P.projects.filter((p) => p.flagship);
const two = (n: number) => String(n).padStart(2, '0');

function Plate({ project, n, pane }: { project: CaseStudy; n: number; pane: { current: Pane | null } }) {
  const app = useApp();
  const words = !/^\d/.test(project.headline.value);
  return (
    <article className="plate" aria-label={project.name}>
      <div className="plate-no" aria-hidden="true"><StageType text={two(n)} lit={0.4} sway={1.4} decorative /></div>
      <Glass tilt={1.5} cut={[0, 56, 0, 56]} bevel={16} thickness={58} frost={0.9} body={0.36} paneRef={pane}>
        <div className="plate-in">
          <div className="drawing" data-inspect>
            <VizCanvas create={PROJECT_VISUALS[project.visual]} label={`${project.name}, animated illustration`} />
            <i className="reg r1" /><i className="reg r2" /><i className="reg r3" /><i className="reg r4" />
          </div>
          <div className="plate-copy">
            <p className="meta"><span>Plate {two(n)}/{two(FLAGSHIP.length)}</span><span>{project.scope}</span><span>{project.year}</span></p>
            <h3>{project.name}</h3>
            <p className="tagline">{project.tagline}</p>
            <p className={words ? 'gauge in-words' : 'gauge'}>
              <strong>{words ? project.headline.value : <Scramble text={project.headline.value} on="view" seconds={1} className="num" />}</strong>
              <span>{project.headline.label}</span>
            </p>
            <p className="badges">{project.badges.join(' / ')}</p>
            <Magnetic pull={0.16}><button type="button" className="key solid" data-cue="Open" aria-haspopup="dialog" onClick={() => app.openProject(project.id)}><span>View case study<span className="sr">: {project.name}</span></span></button></Magnetic>
          </div>
        </div>
      </Glass>
    </article>
  );
}

/**
 * Scrolling down drives the plates sideways. Each one turns as it crosses the screen, face-on
 * only at the centre. On small screens, or with reduced motion, they simply stack.
 */
export function Work() {
  const run = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const panes = useRef(FLAGSHIP.map(() => ({ current: null as Pane | null })));
  const stops = useRef<number[]>([]);
  /** Where the last press was heading, so quick presses add up and do not wait for the slide. */
  const goal = useRef({ i: 0, at: -Infinity });

  useEffect(() => {
    const box = run.current;
    const rail = track.current;
    if (!box || !rail || !pin.current) return;
    const wide = window.matchMedia('(min-width: 1021px) and (min-height: 600px)');
    const plates = [...rail.querySelectorAll<HTMLElement>('.plate')];
    const slots = plates.map((p) => p.querySelector<HTMLElement>('.glass-slot')!);
    const faces = plates.map((p) => p.querySelector<HTMLElement>('.glass')!);
    const x = new Spring(0, { stiffness: 210, damping: 27, mass: 1 });
    let on = false;
    let span = 0;
    let base: { left: number; width: number }[] = [];

    const measure = () => {
      on = wide.matches && !motion.reduced;
      box.toggleAttribute('data-h', on);
      if (!on) {
        box.style.height = '';
        rail.style.transform = '';
        slots.forEach((s) => (s.style.transform = ''));
        faces.forEach((f) => f.style.removeProperty('--warp-y'));
        panes.current.forEach((p) => p.current && (p.current.warpY = 0));
        stops.current = [];
        return;
      }
      const W = window.innerWidth;
      span = Math.max(0, rail.scrollWidth - W);
      box.style.height = `${span + window.innerHeight}px`;
      base = plates.map((p) => ({ left: p.offsetLeft, width: p.offsetWidth }));
      stops.current = base.map((b) => clamp(b.left + b.width / 2 - W / 2, 0, span));
    };
    measure();
    const ro = onResize(measure);
    ro.observe(document.documentElement);
    ro.observe(rail);
    wide.addEventListener('change', measure);
    document.fonts.ready.then(measure);

    const stop = onTick((dt) => {
      if (!on) return;
      const top = box.getBoundingClientRect().top;
      x.target = clamp(-top, 0, span);
      if (top > window.innerHeight * 1.3 || top + span + window.innerHeight < -300) {
        x.set(x.target);
        return;
      }
      x.step(dt);
      const W = window.innerWidth;
      rail.style.transform = `translate3d(${(-x.value).toFixed(2)}px,0,0)`;
      if (ghost.current) ghost.current.style.transform = `translate3d(${(-x.value * 0.42).toFixed(2)}px,0,0)`;
      let nearest = 0;
      let best = Infinity;
      base.forEach((b, i) => {
        const off = (b.left + b.width / 2 - x.value - W / 2) / W;
        const c = clamp(off, -1.1, 1.1);
        const turn = c * -26 + clamp(x.velocity / 5200, -1, 1) * -5;
        faces[i].style.setProperty('--warp-y', `${turn.toFixed(3)}deg`);
        const pane = panes.current[i].current;
        if (pane) pane.warpY = (turn * Math.PI) / 180;
        slots[i].style.transform = `scale(${(1 - Math.abs(c) * 0.13).toFixed(4)})`;
        if (Math.abs(off) < best) { best = Math.abs(off); nearest = i; }
      });
      if (count.current) {
        const next = two(nearest + 1);
        if (count.current.textContent !== next) count.current.textContent = next;
      }
    });
    return () => {
      stop();
      ro.disconnect();
      wide.removeEventListener('change', measure);
    };
  }, []);

  const show = (i: number) => {
    if (!run.current || !stops.current.length) return;
    const to = clamp(i, 0, FLAGSHIP.length - 1);
    goal.current = { i: to, at: performance.now() };
    scrollToY(run.current.getBoundingClientRect().top + window.scrollY + stops.current[to]);
  };
  const current = () => Number(count.current?.textContent ?? 1) - 1;
  const step = (by: number) => show((performance.now() - goal.current.at < 1400 ? goal.current.i : current()) + by);
  const intoView = (i: number) => {
    // The browser may try to scroll the clipped row itself. Put it back and use the page instead.
    if (pin.current) pin.current.scrollLeft = 0;
    if (stops.current.length && i !== current()) show(i);
  };

  return (
    <section id="work" className="work">
      <div className="run" ref={run}>
        <div className="pin" ref={pin}>
          <div className="ghost" ref={ghost} aria-hidden="true"><StageType text="SHIPPED TO PRODUCTION" tone="ghost" lit={1} sway={1.2} decorative /></div>
          <div className="track" ref={track}>
            <header className="work-head">
              <Index n="01" label="Work" />
              <Kinetic before="Systems I shipped, and what" accent="changed" after="." />
              <p>One from JPMorganChase and four from HighRadius. Each opens into the problem, a live schematic, and what every decision cost.</p>
            </header>
            {FLAGSHIP.map((p, i) => (
              <div key={p.id} className="plate-slot" onFocus={() => intoView(i)}><Plate project={p} n={i + 1} pane={panes.current[i]} /></div>
            ))}
          </div>
          <div className="stepper">
            <button type="button" className="key small" onClick={() => step(-1)}><span>Prev</span></button>
            <p className="num"><span ref={count}>01</span>/{two(FLAGSHIP.length)}</p>
            <button type="button" className="key small" onClick={() => step(1)}><span>Next</span></button>
          </div>
        </div>
      </div>
    </section>
  );
}

