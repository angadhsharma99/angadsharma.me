import { useEffect, useRef, useState } from 'react';
import { PROFILE_DATA as P, type Role } from '../profile';
import { Glass } from '../glass/Glass';
import { StageType } from '../glass/StageType';
import { Index, Kinetic } from '../ui/Kinetic';
import { Scramble } from '../ui/Scramble';
import { IconOut } from '../ui/Icons';
import { onTick } from '../engine/ticker';
import { useApp } from '../ui/app';
import { clamp, Spring } from '../engine/spring';

function Entry({ role, startOpen }: { role: Role; startOpen: boolean }) {
  const app = useApp();
  const [open, setOpen] = useState(startOpen);
  return (
    <li className="entry" data-open={open || undefined} data-current={role.period.endsWith('now') || undefined}>
      <button type="button" className="entry-head" aria-expanded={open} aria-controls={`role-${role.id}`} data-cue={open ? 'Close' : 'Open'} onClick={() => setOpen(!open)}>
        <span className="year" aria-hidden="true">{role.period.match(/\d{4}/)?.[0]}</span>
        <time><Scramble text={role.period} on="both" seconds={0.5} /></time>
        <strong>{role.title}</strong>
        <span className="where"><span>{role.company}</span><span>{role.location}</span></span>
        <i className="plus" aria-hidden="true" />
      </button>
      <div id={`role-${role.id}`} className="fold" inert={!open}>
        <div>
          <div className="entry-body">
            <p className="summary">{role.summary}</p>
            <div>
              {role.wins.length > 0 && <ul className="wins">{role.wins.map((w) => <li key={w}>{w}</li>)}</ul>}
              {role.awards?.map((a) => <p key={a} className="award"><i className="sig-block" aria-hidden="true" />{a}</p>)}
              <p className="badges">{role.skills.join(' / ')}</p>
              <button type="button" className="key small" data-cue="Open" aria-haspopup="dialog" onClick={() => app.openRole(role.id)}><span>View role details<span className="sr">: {role.title}</span></span></button>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

export function Career() {
  const rail = useRef<HTMLOListElement>(null);
  const beam = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const entries = [...el.querySelectorAll<HTMLElement>('.entry')];
    const level = new Spring(0, { stiffness: 255, damping: 28.4, mass: 1 });
    return onTick((dt) => {
      const r = el.getBoundingClientRect();
      if (r.top > window.innerHeight * 1.2 || r.bottom < -100) return;
      level.target = clamp(window.innerHeight * 0.6 - r.top, 0, r.height);
      level.step(dt);
      if (beam.current) beam.current.style.transform = `scaleY(${(level.value / Math.max(1, r.height)).toFixed(4)})`;
      let current = -1;
      entries.forEach((e, i) => {
        if (e.offsetTop + 30 <= level.value) current = i;
      });
      entries.forEach((e, i) => {
        e.toggleAttribute('data-lit', i <= current);
        e.toggleAttribute('data-now', i === current);
      });
    });
  }, []);
  return (
    <section id="career" className="career">
      <div className="mega full" aria-hidden="true"><StageType text="TRAJECTORY" fit decorative /></div>
      <header className="head">
        <Index n="02" label="Trajectory" />
        <Kinetic before="From first commit to" accent="right now" after="." />
      </header>
      <ol className="ledger" ref={rail}>
        <li className="beam-track" aria-hidden="true"><i ref={beam} /></li>
        {P.roles.map((r, i) => <Entry key={r.id} role={r} startOpen={i < 2} />)}
        <li className="entry study">
          <div className="entry-head">
            <span className="year" aria-hidden="true">2018</span>
            <time>{P.education[0].period}</time>
            <strong>{P.education[0].school}</strong>
            <span className="where">{P.education[0].detail}</span>
          </div>
          {P.education.slice(1).map((e) => <p key={e.school}>{e.school}, {e.detail}</p>)}
        </li>
      </ol>

      <div className="praise">
        {P.recommendations.map((r, i) => (
          <Glass key={r.name} className={`q${i}`} tilt={2} cut={i ? [0, 0, 0, 38] : [0, 38, 0, 0]} bevel={13} body={0.42}>
            <figure>
              <blockquote>“{r.quote}”</blockquote>
              <figcaption><strong>{r.name}</strong><span>{r.title}</span><span>{r.relation}</span></figcaption>
            </figure>
          </Glass>
        ))}
      </div>

      <div className="certs">
        <Index as="h3" n="02.B" label="Certificates" />
        <ul>
          {P.certificates.map((c) => (
            <li key={c.name}><a href={c.href} target="_blank" rel="noreferrer" data-cue="View"><strong>{c.name}</strong><span>{c.issuer}</span><time>{c.date}</time><IconOut width={18} height={18} /></a></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
