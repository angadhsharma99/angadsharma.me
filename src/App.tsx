import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PROFILE_DATA } from './profile';
import { downloadPdf, savePdf } from './ui/resumePdf';
import { LightStage } from './glass/LightStage';
import { startLight } from './ui/light';
import { startInput, scrollToSection } from './engine/input';
import { optics, setOptics } from './engine/optics';
import { startKinetics } from './engine/kinetic';
import { putToSleep, whenAwake, woke } from './engine/awake';
import { startGrid } from './engine/grid';
import { getSignal, setSignal, SIGNALS } from './engine/theme';
import { isSoundOn, play, setSound, startSound } from './engine/sound';
import { AppContext, copyText, type AppActions } from './ui/app';
import { Frame } from './ui/Frame';
import { Reticle } from './ui/Reticle';
import { Toast } from './ui/Toast';
import { CommandPalette } from './ui/CommandPalette';
import { Menu } from './ui/Menu';
import { startRemote } from './engine/remote';
import { Hero } from './sections/Hero';
import { Craft } from './sections/Craft';
import { Mesh } from './sections/Mesh';
import { Now } from './sections/Now';
import { Work } from './sections/Work';
import { Career } from './sections/Career';
import { EarlyBuilds } from './sections/EarlyBuilds';
import { Lab } from './sections/Lab';
import { Contact } from './sections/Contact';
import { CaseStudyDrawer } from './sections/CaseStudyDrawer';
import { RoleDossier } from './sections/RoleDossier';
import { startService } from './jvm/service';
import { request } from './jvm/actuator';
import { Resume } from './sections/Resume';

type Overlay = { kind: 'palette' } | { kind: 'menu' } | { kind: 'resume' } | { kind: 'project' | 'role'; id: string } | null;

const SECTIONS_BELOW = [Now, Mesh, Work, Career, EarlyBuilds, Craft, Lab, Contact];
putToSleep(SECTIONS_BELOW.length);
function Wake({ i }: { i: number }) {
  useEffect(() => woke(i), [i]);
  return null;
}

export default function App() {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [message, setMessage] = useState<{ id: number; text: string } | null>(null);
  const timer = useRef(0);
  const open = useRef<Overlay>(null);
  open.current = overlay;

  const toast = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage({ id: Date.now(), text });
    timer.current = window.setTimeout(() => setMessage(null), 2600);
  }, []);
  const close = useCallback(() => setOverlay(null), []);

  const actions = useMemo<AppActions>(() => ({
    toast,
    openProject: (id) => setOverlay({ kind: 'project', id }),
    openRole: (id) => setOverlay({ kind: 'role', id }),
    openResume: () => setOverlay({ kind: 'resume' }),
    openPalette: () => setOverlay({ kind: 'palette' }),
    openMenu: () => setOverlay({ kind: 'menu' }),
    copyEmail: async () => {
      const address = PROFILE_DATA.email;
      toast((await copyText(address)) ? `Copied ${address}` : `Copying is blocked here. The address is ${address}`);
    },
    cycleAmbient: () => {
      const next = optics.ambient > 0.8 ? 0.45 : optics.ambient > 0.3 ? 0 : 1;
      setOptics({ ambient: next });
      toast(next === 1 ? 'Background light: full' : next === 0 ? 'Background light: off' : 'Background light: dim');
    },
    getResumePdf: async () => {
      const said = import.meta.env.VITE_EMBED ? await savePdf() : downloadPdf();
      if (said) toast(said);
    },
    openLink: (href, label) => {
      // A real link click, so the browser treats it like any other link on the page.
      const a = document.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(`Opening ${label}`);
    },
    toggleDebug: () => {
      setOptics({ debug: !optics.debug });
      toast(optics.debug ? 'Showing surface normals' : 'Showing glass');
    },
    toggleSound: () => {
      setSound(!isSoundOn());
      toast(isSoundOn() ? 'Sound on' : 'Sound off');
    },
    cycleSignal: () => {
      const next = getSignal() === 'red' ? 'lime' : 'red';
      setSignal(next);
      toast(`Signal: ${SIGNALS[next].label.toLowerCase()}`);
    },
    request: (id) => {
      request(id);
      setOverlay(null);
      whenAwake(() => requestAnimationFrame(() => scrollToSection('actuator')));
    },
    go: (id) => {
      setOverlay(null);
      whenAwake(() => requestAnimationFrame(() => scrollToSection(id)));
    },
  }), [toast]);

  useEffect(() => {
    const stops = [startGrid(), startInput(), startKinetics(), startSound(), startLight(), startService(), startRemote()];
    setSignal(getSignal());
    setOptics({});
    const id = location.hash.slice(1);
    if (document.getElementById(id)?.closest('main')) whenAwake(() => void document.fonts.ready.then(() => scrollToSection(id)));
    return () => {
      stops.forEach((stop) => stop());
      clearTimeout(timer.current);
    };
  }, []);

  // The palette answers when it opens and when it is dismissed. Running a command has its own cue.
  const wasPalette = useRef(false);
  const ran = useRef(false);
  useEffect(() => {
    const now = overlay?.kind === 'palette';
    if (now && !wasPalette.current) play('open');
    if (!now && wasPalette.current && !ran.current) play('close');
    wasPalette.current = now;
    ran.current = false;
  }, [overlay]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOverlay((o) => (o?.kind === 'palette' ? null : { kind: 'palette' }));
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || open.current) return;
      const t = e.target as HTMLElement;
      if (t.closest('input:not([type=range]), textarea, [contenteditable]')) return;
      const run = { e: actions.copyEmail, r: actions.openResume, d: actions.toggleDebug, l: actions.cycleAmbient, s: actions.toggleSound, c: actions.cycleSignal, i: () => actions.openLink(PROFILE_DATA.links[0].href, 'LinkedIn') }[e.key.toLowerCase()];
      if (run) {
        e.preventDefault();
        run();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [actions]);

  return (
    <AppContext.Provider value={actions}>
      <LightStage />
      <div id="page">
        <a className="skip" href="#work">Skip to work</a>
        <main>
          {/* Nothing here loads late. The boundaries let React take over the ready-made HTML one
              section at a time, so the page answers a tap while the rest is still waking up. */}
          <Hero />
          {SECTIONS_BELOW.map((Section, i) => <Suspense key={i}><Section /><Wake i={i} /></Suspense>)}
        </main>
        <Frame open={overlay?.kind} />
      </div>
      {overlay?.kind === 'palette' && <CommandPalette onClose={close} onRun={() => { ran.current = true; play('run'); }} />}
      {overlay?.kind === 'menu' && <Menu onClose={close} />}
      {overlay?.kind === 'project' && <CaseStudyDrawer id={overlay.id} onClose={close} />}
      {overlay?.kind === 'role' && <RoleDossier id={overlay.id} onClose={close} />}
      {overlay?.kind === 'resume' && <Resume onClose={close} />}
      <Toast message={message} />
      <Reticle />
    </AppContext.Provider>
  );
}
