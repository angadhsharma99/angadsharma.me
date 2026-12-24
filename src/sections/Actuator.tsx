import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Glass } from '../glass/Glass';
import { Index } from '../ui/Kinetic';
import { Scramble } from '../ui/Scramble';
import { copyText, useApp } from '../ui/app';
import { ENDPOINTS, getReply, request, subscribeReply } from '../jvm/actuator';
import { play } from '../engine/sound';

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?)|(true|false|null)/g;
const ALARM = /^"(DOWN|OPEN|HALF_OPEN|UNKNOWN|BYPASS|CIRCUIT_\w+)"$/;

/** Colours one line of JSON.stringify output: keys, text, numbers and words. */
function paint(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of line.matchAll(TOKEN)) {
    if (m.index > at) out.push(line.slice(at, m.index));
    const [all, text, colon, number] = m;
    const kind = colon ? 'j-key' : text ? (ALARM.test(text) ? 'j-hot' : 'j-text') : number ? 'j-num' : 'j-word';
    out.push(<span key={m.index} className={kind}>{colon ? text : all}</span>);
    if (colon) out.push(colon);
    at = m.index + all.length;
  }
  out.push(line.slice(at));
  return out;
}

export function Actuator() {
  const app = useApp();
  const reply = useSyncExternalStore(subscribeReply, getReply, () => null);
  const [folded, setFolded] = useState(false);
  const body = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (!getReply()) request('health');
  }, []);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [reply?.path]);
  const lines = useMemo(() => reply?.body.split('\n') ?? [], [reply]);

  return (
    <div id="actuator" className="annex">
      <header className="annex-head">
        <Index n="04.B" label="Actuator" />
        <h3>Ask the service yourself</h3>
        <p>Spring Boot Actuator, and a small API over my own career. It all runs in this page, with no server behind it. The compute time is measured in your browser.</p>
      </header>
      <Glass className="console" cut={[0, 40, 0, 40]} bevel={13} body={0.34} tilt={0.8}>
        <div className="console-in">
          <ul className="calls" aria-label="Requests">
            {ENDPOINTS.map((e) => (
              <li key={e.id}>
                <button type="button" aria-pressed={reply?.path === e.path} data-cue="Send" onClick={() => { play('run'); request(e.id); }}>
                  <span><b>GET</b> {e.path}</span><small>{e.about}</small>
                </button>
              </li>
            ))}
          </ul>
          <div className="reply">
            {reply && <>
              <div className="reply-top">
                <p className={reply.status === 200 ? 'status' : 'status hot'} role="status"><Scramble key={reply.id} text={`HTTP/2 ${reply.status} ${reply.reason}`} on="view" seconds={0.4} /></p>
                <button type="button" aria-expanded={!folded} onClick={() => setFolded(!folded)}>{folded ? 'Show headers' : 'Hide headers'}</button>
                <button type="button" onClick={async () => app.toast((await copyText(reply.body)) ? 'Copied the JSON' : 'Copying is blocked here. Select the text instead.')}>Copy JSON</button>
              </div>
              {!folded && <dl className="reply-headers">{reply.headers.map(([k, v]) => <div key={k}><dt>{k}:</dt><dd>{v}</dd></div>)}</dl>}
              <pre ref={body} data-scroll tabIndex={0} aria-label={`Response from ${reply.path}`}><code key={reply.id}>
                {lines.map((l, i) => <span key={i} className="ln" style={{ animationDelay: `${Math.min(i, 26) * 11}ms` }}>{paint(l)}{'\n'}</span>)}
              </code></pre>
            </>}
          </div>
        </div>
      </Glass>
    </div>
  );
}
