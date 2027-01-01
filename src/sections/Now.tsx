import { PROFILE_DATA as P } from '../profile';
import { Glass } from '../glass/Glass';
import { StageType } from '../glass/StageType';
import { Magnetic } from '../ui/Magnetic';
import { useApp } from '../ui/app';

/** The current job, in one screen: the employer's name across the page, and the work under glass. */
export function Now() {
  const app = useApp();
  const { now } = P;
  return (
    <section id="now" className="now-at" aria-labelledby="now-title">
      <header className="now-line">
        <h2 id="now-title">{P.role} at <span className="sr">{P.company}</span></h2>
        <p>{now.since}</p>
      </header>
      <div className="mega full" aria-hidden="true"><StageType text={P.company.toUpperCase()} fit decorative /></div>
      <Glass className="now-slab" cut={[0, 84, 84, 0]} bevel={16} thickness={60} frost={0.1} body={0.5} tilt={1}>
        <div className="now-in">
          <p className="now-lede">{now.lede}</p>
          <ol>
            {now.work.map((w) => <li key={w.name}><h3>{w.name}</h3><p>{w.body}</p></li>)}
          </ol>
          <div className="now-go">
            <Magnetic pull={0.16}><button type="button" className="key solid" data-cue="Open" aria-haspopup="dialog" onClick={() => app.openProject(now.project)}><span>See the registry integration</span></button></Magnetic>
            <Magnetic pull={0.16}><button type="button" className="key" data-cue="Open" aria-haspopup="dialog" onClick={() => app.openRole('jpmc')}><span>Read the full role</span></button></Magnetic>
          </div>
        </div>
      </Glass>
    </section>
  );
}
