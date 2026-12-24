import { PROFILE_DATA as P, type Role } from '../profile';
import { LAYERS, partsFor, ROLE_PROJECTS } from '../engineering';
import { LAYOUT, SVG_WIRES, type NodeId } from '../jvm/flow';
import { APPS } from '../jvm/service';
import { motion } from '../engine/ticker';
import { useApp } from '../ui/app';
import { Dossier } from './Dossier';

const NODES = Object.keys(LAYERS) as NodeId[];

/** The service mesh with this role's skills lit. It shows skills, not anybody's architecture. */
function SkillMesh({ role }: { role: Role }) {
  const lit = partsFor([...role.skills, ...[...role.wins, ...(role.awards ?? [])].filter((w) => /Redis/.test(w)).map(() => 'Redis')]);
  return (
    <div className="arch skill-mesh">
      <div className="board" data-scroll><svg viewBox="-1 -1 102 52" role="img" aria-label={`Lit: ${NODES.filter((n) => lit.has(n)).map((n) => LAYERS[n].name).filter((n, i, all) => all.indexOf(n) === i).join(', ')}`}>
        {SVG_WIRES.map(({ from, to, d }, i) => {
          const on = lit.has(from) && lit.has(to);
          return (
            <g key={i} className={on ? 'wire lit' : 'wire'}>
              <path id={`role-wire-${i}`} d={d} />
              {on && !motion.reduced && <rect className="packet" x="-.7" y="-.7" width="1.4" height="1.4"><animateMotion dur="2.3s" begin={`-${(i * 0.41) % 2}s`} repeatCount="indefinite"><mpath href={`#role-wire-${i}`} /></animateMotion></rect>}
            </g>
          );
        })}
        {NODES.map((id) => {
          const [x, y] = LAYOUT.wide[id];
          return (
            <g key={id} className={lit.has(id) ? 'node lit' : 'node'} transform={`translate(${x * 100} ${y * 50})`}>
              <path className="box" d="M-5.9 -3 H4.7 L5.9 -1.8 V3 H-5.9 Z" />
              <text textAnchor="middle" y=".75">{id.length === 1 ? APPS['abc'.indexOf(id)] : LAYERS[id].short}</text>
            </g>
          );
        })}
      </svg></div>
    </div>
  );
}

export function RoleDossier({ id, onClose }: { id: string; onClose: () => void }) {
  const app = useApp();
  const index = Math.max(0, P.roles.findIndex((r) => r.id === id));
  const role = P.roles[index];
  const next = P.roles[(index + 1) % P.roles.length];
  const projects = (ROLE_PROJECTS[role.id] ?? []).map((p) => P.projects.find((s) => s.id === p)!);
  return (
    <Dossier id={role.id} label={`${role.title}, ${role.company}`} code={`ROLE ${String(index + 1).padStart(2, '0')}`} facts={[role.company, role.period]} onClose={onClose}>
      <h2 className="role-title">{role.title}</h2>
      <p className="dossier-lede">{role.summary}</p>
      <p className="badges dossier-stack">{role.skills.join(' / ')}</p>

      <h3>Where the skills sit</h3>
      <p className="quiet">The lit parts are the skills I list for this role, on a general Java service. This is not a drawing of {role.company}’s systems.</p>
      <SkillMesh role={role} />

      {(role.wins.length > 0 || role.awards) && <>
        <h3>What I did</h3>
        <ul className="wins">{role.wins.map((w) => <li key={w}>{w}</li>)}</ul>
        {role.awards?.map((a) => <p key={a} className="award"><i className="sig-block" aria-hidden="true" />{a}</p>)}
      </>}

      {projects.length > 0 && <>
        <h3>Case studies from this role</h3>
        <ul className="role-links">
          {projects.map((p) => (
            <li key={p.id}><button type="button" data-cue="Open" onClick={() => app.openProject(p.id)}><strong>{p.name}</strong><span>{p.tagline}</span></button></li>
          ))}
        </ul>
      </>}

      <button type="button" className="next-study" data-cue="Next" onClick={() => app.openRole(next.id)}>
        <span>{index === P.roles.length - 1 ? 'Back to the latest role' : 'The role before'}</span><strong>{next.title}</strong>
      </button>
    </Dossier>
  );
}
