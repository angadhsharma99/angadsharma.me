import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { FloatingGlass } from '../glass/FloatingGlass';
import { PROFILE_DATA } from '../profile';
import { play } from '../engine/sound';
import { ENDPOINTS } from '../jvm/actuator';
import { APPS, resetService, setConfig, tripBreaker } from '../jvm/service';
import { useService } from '../jvm/useService';
import { PLACES, SECTIONS, useApp } from './app';
import { IconClose } from './Icons';
import { isTouch } from './useMedia';
import { Dialog } from './Dialog';

interface Command {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keys?: string;
  words: string;
  run: () => void;
  /** Runs inside the key press or click itself. Browsers only open new tabs from there. */
  now?: boolean;
}

/** Letters in order, with a bonus for runs and word starts. Returns -1 when it does not match. */
function score(query: string, text: string): number {
  const q = query.toLowerCase().replace(/\s+/g, '');
  const s = text.toLowerCase();
  let at = 0;
  let total = 0;
  let run = 0;
  for (const c of q) {
    const i = s.indexOf(c, at);
    if (i === -1) return -1;
    run = i === at ? run + 1 : 0;
    total += 1 + run * 2 + (i === 0 || s[i - 1] === ' ' ? 4 : 0) - Math.min(i - at, 8) * 0.15;
    at = i + 1;
  }
  return total;
}

export function CommandPalette({ onClose, onRun }: { onClose: () => void; onRun: () => void }) {
  const app = useApp();
  const { config } = useService();
  const { threads, cache, gc, fault } = config;
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const commands = useMemo<Command[]>(() => [
    { id: 'copy', group: 'Do', label: 'Copy email address', hint: PROFILE_DATA.email, keys: 'E', words: 'contact mail hire', run: app.copyEmail },
    { id: 'linkedin', group: 'Do', label: 'Open LinkedIn profile', keys: 'I', words: 'link social connect contact', now: true, run: () => app.openLink(PROFILE_DATA.links[0].href, 'LinkedIn') },
    { id: 'github', group: 'Do', label: 'Open GitHub profile', words: 'link social code source repository', now: true, run: () => app.openLink(PROFILE_DATA.links[1].href, 'GitHub') },
    { id: 'resume', group: 'Do', label: 'Open résumé', keys: 'R', words: 'resume cv print', run: app.openResume },
    { id: 'resume-pdf', group: 'Do', label: 'Download résumé PDF', words: 'resume cv get file save', now: true, run: app.getResumePdf },
    { id: 'light', group: 'Do', label: 'Change background light', keys: 'L', words: 'ambient shader dim off intensity', run: app.cycleAmbient },
    { id: 'sound', group: 'Do', label: 'Sound on or off', keys: 'S', words: 'audio mute unmute click volume', run: app.toggleSound },
    { id: 'signal', group: 'Do', label: 'Swap signal colour', keys: 'C', words: 'accent theme vermilion lime orange color', run: app.cycleSignal },
    { id: 'debug', group: 'Do', label: 'Toggle optical debug mode', keys: 'D', words: 'normals glass shader', run: app.toggleDebug },
    ...ENDPOINTS.map((e) => ({
      id: `get-${e.id}`, group: 'Requests', label: `GET ${e.path}`, hint: e.about, words: 'actuator api rest endpoint json http send', run: () => app.request(e.id),
    })),
    { id: 'trip', group: 'Service', label: 'Trip the circuit breaker', hint: APPS[1], words: 'chaos resilience4j open fail fallback', run: () => { tripBreaker(); app.go('chaos'); } },
    { id: 'fault', group: 'Service', label: fault ? 'Clear the fault' : 'Inject a fault', hint: APPS[1], words: 'chaos break error timeout kill replica', run: () => { setConfig({ fault: !fault }); app.go('chaos'); } },
    { id: 'burst', group: 'Service', label: 'Send 250K requests a second', words: 'chaos load traffic rps stress spike', run: () => { setConfig({ rps: 250_000 }); app.go('chaos'); } },
    { id: 'threads', group: 'Service', label: threads === 'virtual' ? 'Use a platform thread pool' : 'Use virtual threads', words: 'jvm loom executor concurrency', run: () => { setConfig({ threads: threads === 'virtual' ? 'platform' : 'virtual' }); app.go('chaos'); } },
    { id: 'cache', group: 'Service', label: cache ? 'Bypass the Redis cache' : 'Use the Redis cache', words: 'distributed cache database hikari', run: () => { setConfig({ cache: !cache }); app.go('chaos'); } },
    { id: 'gc', group: 'Service', label: gc === 'G1' ? 'Collect with ZGC' : 'Collect with G1', words: 'jvm garbage collector heap pause', run: () => { setConfig({ gc: gc === 'G1' ? 'ZGC' : 'G1' }); app.go('chaos'); } },
    { id: 'calm', group: 'Service', label: 'Reset the service', words: 'chaos defaults normal', run: () => { resetService(); app.go('chaos'); } },
    ...PROFILE_DATA.projects.map((p) => ({
      id: p.id, group: 'Case studies', label: p.name, hint: p.scope, words: `${p.tagline} ${p.badges.join(' ')} project ${p.year}`, run: () => app.openProject(p.id),
    })),
    ...PROFILE_DATA.roles.map((r) => ({
      id: `role-${r.id}`, group: 'Roles', label: r.title, hint: `${r.company}, ${r.period}`, words: `role job details ${r.skills.join(' ')}`, run: () => app.openRole(r.id),
    })),
    ...PROFILE_DATA.certificates.map((c, i) => ({
      id: `cert-${i}`, group: 'Certificates', label: c.name, hint: c.issuer, words: `certificate credential course ${c.date}`, now: true, run: () => app.openLink(c.href, 'the certificate'),
    })),
    ...SECTIONS.map((s) => ({ id: `go-${s.id}`, group: 'Go to', label: s.label, hint: `[${s.n}]`, words: 'section jump', run: () => app.go(s.id) })),
    ...PLACES.map((p) => ({ id: `go-${p.id}`, group: 'Go to', label: p.label, hint: `[${p.n}]`, words: `section jump ${p.words}`, run: () => app.go(p.id) })),
  ], [app, threads, cache, gc, fault]);

  const shown = useMemo(() => {
    if (!query.trim()) return commands;
    return commands
      .map((c) => ({ c, s: Math.max(score(query, c.label) * 2, score(query, `${c.group} ${c.words}`)) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((r) => r.c);
  }, [commands, query]);

  const run = (c: Command | undefined) => {
    if (!c) return;
    onRun();
    if (c.now) c.run();
    onClose();
    // Let the dialog hand focus back before the next one takes it.
    if (!c.now) requestAnimationFrame(c.run);
  };
  const select = (i: number) => {
    const next = (i + shown.length) % Math.max(1, shown.length);
    if (next !== index) play('move');
    setIndex(next);
    list.current?.querySelector(`#cmd-${shown[next]?.id}`)?.scrollIntoView({ block: 'nearest' });
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); select(index + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select(index - 1); }
    else if (e.key === 'Home') { e.preventDefault(); select(0); }
    else if (e.key === 'End') { e.preventDefault(); select(shown.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); run(shown[index]); }
  };

  const grouped = !query.trim();
  return (
    <Dialog label="Command line" onClose={onClose} className="hud-dialog">
      <i className="hud-mark m-tl" aria-hidden="true" /><i className="hud-mark m-tr" aria-hidden="true" />
      <i className="hud-mark m-br" aria-hidden="true" /><i className="hud-mark m-bl" aria-hidden="true" />
      <FloatingGlass cut={[0, 28, 0, 28]} bevel={10} thickness={20} blur={10} className="cli" onKeyDown={key}>
        <div className="cli-line">
          <span aria-hidden="true">&gt;</span>
          <input
 {...(isTouch() ? {} : { 'data-autofocus': true })} id="palette-input" type="text" value={query} placeholder="Type a command" autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded="true" aria-controls="palette-list" aria-label="Search commands"
            aria-activedescendant={shown[index] ? `cmd-${shown[index].id}` : undefined}
            onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
          />
          <span className="cli-count" aria-hidden="true">{String(shown.length).padStart(2, '0')}</span>
          <button type="button" className="shut" aria-label="Close the command line" {...(isTouch() ? { 'data-autofocus': true } : {})} onClick={onClose}><IconClose /></button>
        </div>
        <ul ref={list} id="palette-list" role="listbox" aria-label="Commands">
          {shown.map((c, i) => (
            <li key={c.id} role="presentation" className={grouped && c.group !== shown[i - 1]?.group ? 'first' : undefined}>
              <span className="cli-group" aria-hidden="true">{grouped ? (c.group !== shown[i - 1]?.group ? c.group : '') : c.group}</span>
              <div id={`cmd-${c.id}`} role="option" aria-selected={i === index} className="cli-item"
                onPointerMove={() => i !== index && setIndex(i)} onClick={() => run(c)}>
                <span>{c.label}</span>
                {c.hint && <small>{c.hint}</small>}
                {c.keys && <kbd>{c.keys}</kbd>}
              </div>
            </li>
          ))}
          {!shown.length && <li className="cli-empty">Nothing matches “{query}”. Try “email”, “work” or “rules”.</li>}
        </ul>
        <p className="cli-foot"><span>[↑↓] move</span><span>[Enter] run</span><span>[Esc] close</span></p>
      </FloatingGlass>
    </Dialog>
  );
}
