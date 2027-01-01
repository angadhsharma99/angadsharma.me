import { useEffect, useRef } from 'react';
import { Index } from '../ui/Kinetic';
import { Fader } from '../ui/Fader';
import { VizCanvas } from '../ui/VizCanvas';
import { createBayMesh, createScope, createWindow, watchFlow } from '../viz/bay';
import {
  APPS, clock, compact, MODEL, ms, resetService, RPS_MAX, RPS_MIN, setConfig, subscribeService, tripBreaker,
  type BreakerState, type LogLine,
} from '../jvm/service';
import { useService } from '../jvm/useService';
import { whileSeen } from '../engine/sight';
import { play } from '../engine/sound';

/** The fader moves on a log scale, so 1K to 10K gets as much travel as 25K to 250K. */
const RANGE = Math.log(RPS_MAX / RPS_MIN);
const toRps = (v: number) => {
  const raw = RPS_MIN * Math.exp((v / 100) * RANGE);
  const step = raw < 10_000 ? 500 : raw < 100_000 ? 1_000 : 5_000;
  return Math.round(raw / step) * step;
};
const toFader = (rps: number) => (Math.log(rps / RPS_MIN) / RANGE) * 100;

function Switch<T extends string>({ name, code, options, value, onPick }: { name: string; code: string; options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="throw" role="group" aria-label={name}>
      <p><b>{code}</b> {name}</p>
      <div>
        {options.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={id === value} onClick={() => { play('move'); onPick(id); }}><span>{label}</span></button>
        ))}
      </div>
    </div>
  );
}

const STATES: [BreakerState, string][] = [['CLOSED', 'Calls pass'], ['OPEN', 'Calls go elsewhere'], ['HALF_OPEN', 'Ten calls on trial']];

function Printer({ lines }: { lines: readonly LogLine[] }) {
  const box = useRef<HTMLOListElement>(null);
  const stuck = useRef(true);
  useEffect(() => {
    const el = box.current;
    if (el && lines.length && stuck.current) el.scrollTop = el.scrollHeight;
  }, [lines]);
  return (
    <ol className="printer" ref={box} data-scroll tabIndex={0} aria-label="Service log"
      onScroll={(e) => { const el = e.currentTarget; stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24; }}>
      {lines.map((l) => (
        <li key={l.id} className={l.level === 'INFO' ? undefined : 'hot'}>
          <time>{clock(l.at)}</time> <span>[ {l.thread} ]</span> <b>{l.level.padEnd(5)}</b> <i>{l.logger}</i> — {l.text}
        </li>
      ))}
    </ol>
  );
}

export function Chaos() {
  const root = useRef<HTMLDivElement>(null);
  const { config, stats, breaker, logs } = useService(root);
  useEffect(() => {
    if (!root.current) return;
    let unwatch: (() => void) | null = null;
    const unsee = whileSeen(root.current, (seen) => {
      if (seen) unwatch ??= watchFlow();
      else { unwatch?.(); unwatch = null; }
    });
    return () => {
      unsee();
      unwatch?.();
    };
  }, []);

  const left = Math.max(0, MODEL.openSeconds - breaker.since);
  const busy = stats.p99 > 60;
  return (
    <div id="chaos" className="annex">
      <header className="annex-head">
        <Index n="04.A" label="Chaos bay" />
        <h3>Push it until something gives</h3>
        <p>Simulated load on the service from the top of the page. Raise the traffic, take away the cache, or break one of the three Java apps, and watch it recover.</p>
      </header>

      <div className="unit-04 bay" ref={root} role="group" aria-label="JVM load and circuit breaker chaos bay">
        <i className="screw c1" aria-hidden="true" /><i className="screw c2" aria-hidden="true" /><i className="screw c3" aria-hidden="true" /><i className="screw c4" aria-hidden="true" />
        <div className="plate-top"><b>Load test</b><span>JVM load and circuit breaker</span><span>Simulated service</span></div>

        <div className="screen bay-map" data-inspect>
          <VizCanvas create={createBayMesh} subscribe={subscribeService} label={`Requests crossing the service mesh. The breaker on ${APPS[1]} is ${breaker.state}.`} />
          <dl>
            <div><dt>Served</dt><dd>{compact(stats.served)}/s</dd></div>
            <div><dt>p99</dt><dd className={busy ? 'blink' : undefined}>{ms(stats.p99)}</dd></div>
            <div><dt>Failed or refused</dt><dd>{compact(stats.errors + stats.shed)}/s</dd></div>
          </dl>
        </div>

        <div className="bay-controls">
          <Fader id="rps" code="RPS" label="Traffic load" min={0} max={100} step={0.5} value={toFader(config.rps)} onChange={(v) => setConfig({ rps: toRps(v) })} format={() => compact(config.rps)} />
          <div className="throws">
            <Switch name="Thread mode" code="THR" value={config.threads} options={[['platform', 'Platform pool'], ['virtual', 'Virtual threads']]} onPick={(threads) => setConfig({ threads })} />
            <Switch name="Distributed cache" code="CCH" value={config.cache ? 'on' : 'off'} options={[['on', 'Active'], ['off', 'Bypass']]} onPick={(v) => setConfig({ cache: v === 'on' })} />
            <Switch name="Collector" code="GC" value={config.gc} options={[['G1', 'G1'], ['ZGC', 'ZGC']]} onPick={(gc) => setConfig({ gc })} />
          </div>
        </div>

        <div className="screen bay-breaker">
          <ol className="states">
            {STATES.map(([id, what]) => <li key={id} aria-current={breaker.state === id ? 'step' : undefined}><b>{id}</b><span>{what}</span></li>)}
          </ol>
          <VizCanvas create={createWindow} subscribe={subscribeService} label={`Last 100 calls to ${APPS[1]}, ${Math.round(breaker.failureRate)} percent failed`} />
          <p className="states-note">
            {breaker.state === 'CLOSED' && <>Failure rate <b>{Math.round(breaker.failureRate)}%</b> of the last 100 calls to {APPS[1]}. Opens at {MODEL.threshold}%.</>}
            {breaker.state === 'OPEN' && <>{APPS[1]} gets no calls. Trying it again in <b>{left.toFixed(0)} s</b>.</>}
            {breaker.state === 'HALF_OPEN' && <>Trial calls to {APPS[1]}. Half of them must succeed to close it.</>}
          </p>
        </div>

        <div className="bay-keys">
          <button type="button" className="trip" onClick={() => { play('run'); tripBreaker(); }}><span>Trip circuit breaker</span></button>
          <button type="button" aria-pressed={config.fault} onClick={() => { play('run'); setConfig({ fault: !config.fault }); }}><span>{config.fault ? 'Clear the fault' : `Inject fault in ${APPS[1]}`}</span></button>
          <button type="button" onClick={() => { play('move'); resetService(); }}><span>Reset</span></button>
        </div>

        <div className="screen bay-scope"><VizCanvas create={createScope} subscribe={subscribeService} label={`p99 latency ${ms(stats.p99)} and heap ${(stats.heap / 1024).toFixed(1)} gigabytes over the last 24 seconds`} /></div>

        <div className="screen bay-log"><Printer lines={logs} /></div>
      </div>
    </div>
  );
}
