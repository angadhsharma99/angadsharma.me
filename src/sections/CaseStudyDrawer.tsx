import { useState } from 'react';
import { PROFILE_DATA as P, type CaseStudy } from '../profile';
import { VizCanvas } from '../ui/VizCanvas';
import { PROJECT_VISUALS } from '../viz/projects';
import { RFCS } from '../engineering';
import { Dossier, Records, Schematic } from './Dossier';
import { useApp } from '../ui/app';

function Architecture({ study }: { study: CaseStudy }) {
  const { nodes, edges, note } = study.architecture;
  const [picked, setPicked] = useState(nodes[0].id);
  const at = (id: string) => nodes.find((n) => n.id === id)!;
  const node = at(picked);
  const W = 21;
  const H = 9;
  return (
    <div className="arch">
      <div className="board" data-scroll><svg viewBox="-2 0 104 60" role="group" aria-label={`${study.name} architecture. ${note}`}>
        {edges.map(([a, b]) => {
          const from = at(a);
          const to = at(b);
          const on = a === picked || b === picked;
          // Wires run square, like a schematic.
          const mid = (from.x + to.x) / 2;
          const d = from.x === to.x ? `M${from.x} ${from.y} V${to.y}` : `M${from.x} ${from.y} H${mid} V${to.y} H${to.x}`;
          return (
            <g key={`${a}-${b}`} className={on ? 'wire on' : 'wire'}>
              <path d={d} />
              <path d={d} className="flow" pathLength={100} />
            </g>
          );
        })}
        {nodes.map((n) => (
          <g key={n.id} className={n.id === picked ? 'node on' : 'node'} transform={`translate(${n.x} ${n.y})`} role="button" tabIndex={0}
            aria-pressed={n.id === picked} aria-label={n.label} onClick={() => setPicked(n.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(n.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(n.id); } }}>
            <path className="box" d={`M${-W / 2} ${-H / 2} H${W / 2 - 1.8} L${W / 2} ${-H / 2 + 1.8} V${H / 2} H${-W / 2} Z`} />
            <text textAnchor="middle" y="1">{n.label}</text>
          </g>
        ))}
      </svg></div>
      <p className="arch-detail" aria-live="polite"><strong>{node.label}</strong> {node.detail}</p>
    </div>
  );
}

const show = (v: number, unit: string) => `${v.toLocaleString('en-IN')}${unit}`;

export function CaseStudyDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const app = useApp();
  const index = Math.max(0, P.projects.findIndex((p) => p.id === id));
  const study = P.projects[index];
  const next = P.projects[(index + 1) % P.projects.length];
  const rfc = RFCS[study.id];
  const no = String(index + 1).padStart(2, '0');
  return (
    <Dossier id={study.id} label={`${study.name} case study`} code={`CASE STUDY ${no}`} facts={[study.scope, study.year]} onClose={onClose}>
      <h2>{study.name}</h2>
      <p className="dossier-lede">{study.tagline}</p>
      <p className="badges dossier-stack">{study.badges.join(' / ')}</p>
      <div className="drawing" data-inspect><VizCanvas create={PROJECT_VISUALS[study.visual]} label={`${study.name}, animated illustration`} /></div>

      <h3>The challenge</h3>
      {study.challenge.map((c) => <p key={c}>{c}</p>)}

      <h3>How it fits together</h3>
      {rfc ? <>
        <p className="quiet">Solid parts are on my LinkedIn. Dashed parts are design notes: how a system like this is usually built, not a description of {study.scope}’s own.{study.caution && ` ${study.caution}`}</p>
        <Schematic key={study.id} rfc={rfc} name={study.name} />
      </> : <>
        <p className="quiet">{study.architecture.note}</p>
        <Architecture study={study} />
      </>}

      <h3>Key decisions</h3>
      <ul className="tradeoffs">
        {study.decisions.map((t) => (
          <li key={t.chose}>
            <p><strong>{t.chose}</strong> <span className="over">over</span> {t.over}</p>
            <p>{t.because}</p>
          </li>
        ))}
      </ul>

      {rfc && <>
        <h3>Engineering trade-offs</h3>
        <p className="quiet">Some of these decisions are on my LinkedIn. A design note is how I would reason about the same problem.</p>
        <Records records={rfc.records} />
      </>}

      <h3>Outcome</h3>
      {study.impact.length > 0 && <div className="impact">
        {study.impact.map((m) => {
          const max = Math.max(m.before, m.after);
          return (
            <div key={m.label}>
              <p>{m.label}</p>
              <div className="bar"><span>Before</span><i style={{ width: `${(m.before / max) * 100}%` }} /><b className="num">{show(m.before, m.unit)}</b></div>
              <div className="bar after"><span>After</span><i style={{ width: `${(m.after / max) * 100}%` }} /><b className="num">{show(m.after, m.unit)}</b></div>
            </div>
          );
        })}
      </div>}
      {study.impactNote && <p className="quiet">{study.impactNote}</p>}
      {study.outcomes.length > 0 && <ul className="wins outcomes">{study.outcomes.map((o) => <li key={o}>{o}</li>)}</ul>}

      <button type="button" className="next-study" data-cue="Next" onClick={() => app.openProject(next.id)}>
        <span>Next case study</span><strong>{next.name}</strong>
      </button>
    </Dossier>
  );
}
