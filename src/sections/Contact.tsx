import { PROFILE_DATA as P, FULL_NAME } from '../profile';
import { Glass } from '../glass/Glass';
import { Index, Kinetic } from '../ui/Kinetic';
import { Magnetic } from '../ui/Magnetic';
import { useApp } from '../ui/app';
import { usePdf } from '../ui/resumePdf';
import { useVisitor } from '../ui/useMedia';

/** The one-file copy has no neighbours, so there it opens the page on the live site. */
const ABOUT = import.meta.env.MODE === 'single' ? `${P.site}/about` : './about';

export function Contact() {
  const app = useApp();
  const pdf = usePdf();
  const [user, host] = P.email.split('@');
  // Kept out of the ready-made HTML in one piece: address harvesters read it, and Cloudflare rewrites it.
  const copies = useVisitor(() => `Copy ${P.email}`, 'Copy my email address');
  return (
    <section id="contact" className="contact">
      <header className="head">
        <Index n="05" label="Contact" />
        <Kinetic before={P.contact.before} accent={P.contact.accent} after={P.contact.after} />
        <p>{P.contact.body}</p>
      </header>

      <button type="button" className="mail" onClick={app.copyEmail} aria-label={copies} data-cue="Copy">
        <span className="mail-text" aria-hidden="true">{user}<wbr />@{host}</span>
        <span className="mail-wipe" aria-hidden="true"><span>{user}<wbr />@{host}</span></span>
      </button>

      <ul className="wires" data-pdf={pdf || undefined}>
        {P.links.map((l) => <li key={l.id}><Magnetic pull={0.1}><a href={l.href} target="_blank" rel="me noreferrer" data-cue="Visit"><span>{l.label}</span><span>{l.href.replace(/^https:\/\/(www\.)?|\/$/g, '')}</span></a></Magnetic></li>)}
        {pdf && <li><Magnetic pull={0.1}><button type="button" onClick={app.getResumePdf} data-cue="Save"><span>Résumé PDF</span><span>Download the one-page version</span></button></Magnetic></li>}
        <li><Magnetic pull={0.1}><button type="button" onClick={app.openResume} data-cue="Open"><span>Résumé</span><span>Read it on this page</span></button></Magnetic></li>
        <li className="now"><span><i className="pulse" aria-hidden="true" />{P.availability.label}</span><span>{P.location ?? 'Bengaluru'}</span></li>
      </ul>

      <footer className="colophon">
        <Glass cut={[0, 0, 0, 40]} bevel={16} thickness={72} frost={0.25} body={0.5} className="colophon-bar">
          <div>
            <span>© 2027 {FULL_NAME}. All rights reserved.<small>{P.location}. A personal site. It doesn’t speak for {P.company}.</small></span>
            <nav aria-label="Foot of the page"><a href={ABOUT}>About {FULL_NAME}</a><button type="button" onClick={() => app.go('home')}>Back to top</button></nav>
          </div>
        </Glass>
      </footer>
    </section>
  );
}
