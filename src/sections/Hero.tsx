import type { CSSProperties } from 'react';
import { BUILT, PROFILE_DATA as P, yearsSince, type Metric } from '../profile';
import { Glass } from '../glass/Glass';
import { StageType } from '../glass/StageType';
import { Magnetic } from '../ui/Magnetic';
import { Decode } from '../ui/Kinetic';
import { Scramble } from '../ui/Scramble';
import { useApp } from '../ui/app';
import { useVisitor } from '../ui/useMedia';

/** How far each slab climbs into the name, as a share of the type size. No two line up. */
const CLIMB = [0.2, 0.46, 0.08, 0.34];

/** Years are counted to today, not to the day the page was built. */
function Figure({ m }: { m: Metric }) {
  const read = (at?: number) => (m.since ? Number(yearsSince(m.since, at).toFixed(m.decimals ?? 0)) : (m.value ?? 0));
  const value = useVisitor(() => read(), read(BUILT));
  return <Decode value={value} decimals={m.decimals} prefix={m.prefix} suffix={m.suffix} />;
}

export function Hero() {
  const app = useApp();
  return (
    <section id="home" className="hero" aria-label="Introduction">
      <h1 aria-label={`${P.firstName} ${P.lastName}`}>
        <span className="hero-first"><StageType text={P.firstName.toUpperCase()} opening={-0.012} delay={0.1} /></span>
        <span className="hero-last"><StageType text={P.lastName.toUpperCase()} opening={-0.012} delay={0.26} /></span>
      </h1>

      <div className="hero-id">
        <p className="index"><Scramble text="[00 // SYSTEM ONLINE]" on="view" seconds={0.9} /></p>
        <p className="hero-role">{P.role}, <br />{P.company}</p>
        <p>{P.summary}</p>
      </div>

      <div className="hero-foot">
        <div className="hero-pitch">
          <p className="lede">{P.positioning.before} <mark>{P.positioning.accent}</mark>{P.positioning.after}</p>
          <div className="actions">
            <Magnetic pull={0.2}><button type="button" className="key solid" data-cue="Go" onClick={() => app.go('work')}><span>Explore flagship work</span></button></Magnetic>
            <Magnetic pull={0.2}><button type="button" className="key" data-cue="Copy" onClick={app.copyEmail}><span>Copy direct email</span></button></Magnetic>
          </div>
        </div>
        <div className="hud">
          {P.metrics.map((m, i) => (
            <Glass key={m.label} className="hud-slab" tilt={6} cut={i % 2 ? [0, 0, 26, 0] : [0, 26, 0, 0]} bevel={13} frost={0.5} body={0.62} style={{ '--climb': CLIMB[i % CLIMB.length] } as CSSProperties}>
              <div className="hud-in">
                <strong>{m.text ?? <Figure m={m} />}</strong>
                <span>{m.label}</span>
              </div>
            </Glass>
          ))}
        </div>
      </div>
    </section>
  );
}
