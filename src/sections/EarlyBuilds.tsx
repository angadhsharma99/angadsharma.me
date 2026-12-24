import { PROFILE_DATA as P, type CaseStudy } from '../profile';
import { Glass } from '../glass/Glass';
import { Index, Kinetic } from '../ui/Kinetic';
import { VizCanvas } from '../ui/VizCanvas';
import { PROJECT_VISUALS } from '../viz/projects';
import { useApp } from '../ui/app';

const BUILDS = P.projects.filter((p) => !p.flagship);
const SIDE_CUTS = [[0, 34, 0, 0], [34, 0, 0, 0], [0, 0, 34, 0]] as const;

function SideSlab({ project, i }: { project: CaseStudy; i: number }) {
  const app = useApp();
  return (
    <Glass className={`side s${i}`} tilt={2.4} cut={SIDE_CUTS[i % 3]} bevel={12} body={0.42}>
      <article className="side-in">
        <div className="drawing" data-inspect><VizCanvas create={PROJECT_VISUALS[project.visual]} label={`${project.name}, animated illustration`} /></div>
        <p className="meta"><span>{project.scope}</span><span>{project.year}</span></p>
        <h4>{project.name}</h4>
        <p>{project.tagline}</p>
        <p className="badges">{project.badges.join(' / ')}</p>
        <button type="button" className="key small" data-cue="Open" aria-haspopup="dialog" onClick={() => app.openProject(project.id)}><span>View case study<span className="sr">: {project.name}</span></span></button>
      </article>
    </Glass>
  );
}

/** College and personal projects. They sit after the production work and the roles on purpose. */
export function EarlyBuilds() {
  return (
    <section id="early-builds" className="own" aria-label="Early builds and personal projects">
      <div className="own-head">
        <Index n="02.C" label="Early engineering builds" />
        <Kinetic as="h3" before="Early engineering" accent="builds" after="." />
        <p>Two personal projects from college, and the renderer behind this site.</p>
      </div>
      {BUILDS.map((p, i) => <SideSlab key={p.id} project={p} i={i} />)}
    </section>
  );
}
