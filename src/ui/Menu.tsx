import { FloatingGlass } from '../glass/FloatingGlass';
import { PROFILE_DATA as P } from '../profile';
import { Dialog } from './Dialog';
import { IconClose } from './Icons';
import { PLACES, SECTIONS, useApp } from './app';
import { usePdf } from './resumePdf';
import { useOptics } from './useOptics';
import { useSignal } from './useSignal';
import { useSound } from './useSound';

/** The whole site on one sheet, for screens with no room for the full frame and no keyboard. */
export function Menu({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const pdf = usePdf();
  const sound = useSound();
  const signal = useSignal();
  const { ambient } = useOptics();
  const level = ambient > 0.8 ? 'full' : ambient > 0.3 ? 'dim' : 'off';
  return (
    <Dialog label="Menu" onClose={onClose} className="menu-dialog">
      <FloatingGlass bevel={10} thickness={20} blur={14} className="menu">
        <div className="menu-bar">
          <span>Contents</span>
          <button type="button" className="shut" data-autofocus aria-label="Close the menu" onClick={onClose}><IconClose /></button>
        </div>
        <div className="menu-body" data-arrows>
          <ol className="menu-places">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => app.go(s.id)}><i>{s.n}</i><strong>{s.label}</strong></button>
                {PLACES.filter((p) => p.n.startsWith(s.n)).map((p) => (
                  <button key={p.id} type="button" className="sub" onClick={() => app.go(p.id)}><i>{p.n}</i><span>{p.label}</span></button>
                ))}
              </li>
            ))}
          </ol>
          <div className="menu-do">
            {pdf && <button type="button" onClick={app.getResumePdf}>Download résumé PDF</button>}
            <button type="button" onClick={app.openResume}>Read the résumé</button>
            <button type="button" onClick={app.copyEmail}>Copy email address</button>
            <a href={P.links[0].href} target="_blank" rel="noreferrer">Open LinkedIn</a>
            <button type="button" onClick={app.openPalette}>Command line</button>
            <button type="button" aria-pressed={sound} onClick={app.toggleSound}>Sound: {sound ? 'on' : 'off'}</button>
            <button type="button" onClick={app.cycleAmbient}>Background light: {level}</button>
            <button type="button" onClick={app.cycleSignal}>Signal colour: {signal}</button>
          </div>
        </div>
      </FloatingGlass>
    </Dialog>
  );
}
