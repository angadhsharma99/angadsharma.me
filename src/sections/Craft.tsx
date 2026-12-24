import { useCallback, useMemo, useRef } from 'react';
import { PROFILE_DATA as P, type Capability } from '../profile';
import { Glass } from '../glass/Glass';
import { Index, Kinetic } from '../ui/Kinetic';
import { VizCanvas } from '../ui/VizCanvas';
import { createHeap } from '../viz/heap';
import { createThreads, type ThreadControl } from '../viz/threads';
import { createPersistence } from '../viz/persistence';
import { createEvents } from '../viz/events';
import { compact, ms, setConfig, subscribeService } from '../jvm/service';
import { useService } from '../jvm/useService';
import { createStream, type StreamControl } from '../viz/stream';
import { createTrace } from '../viz/trace';
import { createOrbit } from '../viz/orbit';
import { StageType } from '../glass/StageType';

const text = (id: Capability['id']) => P.capabilities.find((c) => c.id === id)!;

const CODES: Record<Capability['id'], string> = { heap: 'A', threads: 'B', persistence: 'C', events: 'D', rules: 'E', trace: 'F', stack: 'G' };

function Head({ id }: { id: Capability['id'] }) {
  const c = text(id);
  return (
    <header className="unit-head">
      <span className="unit-code" aria-hidden="true">{CODES[id]}</span>
      <div><h3>{c.title}</h3><p>{c.body}</p></div>
    </header>
  );
}

const PRESS = (on: boolean) => ({ 'aria-pressed': on });

function Heap() {
  const box = useRef<HTMLDivElement>(null);
  const { config, stats } = useService(box);
  return (
    <Glass className="u-heap" tilt={1.6} cut={[0, 44, 0, 0]} bevel={13} body={0.4}>
      <div className="unit" ref={box}>
        <Head id="heap" />
        <VizCanvas create={createHeap} subscribe={subscribeService} label="A 4 gigabyte Java heap as regions. Eden fills and is swept, survivors move on, and heap use, pauses and p99 latency are charted over 24 seconds." />
        <footer className="readout">
          <div className="pair" role="group" aria-label="Garbage collector">
            {(['G1', 'ZGC'] as const).map((gc) => <button key={gc} type="button" className="key small" {...PRESS(config.gc === gc)} onClick={() => setConfig({ gc })}><span>{gc}</span></button>)}
          </div>
          <span>Last pause <b className="num">{ms(stats.pause)}</b></span>
          <span>Heap <b className="num">{(stats.heap / 1024).toFixed(1)}/4 GB</b></span>
          <span>p99 <b className="num">{ms(stats.p99)}</b></span>
        </footer>
      </div>
    </Glass>
  );
}

function Threads() {
  const box = useRef<HTMLDivElement>(null);
  const { config } = useService(box);
  const control = useRef<ThreadControl>({ burst: () => {}, read: () => ({ waiting: 0, parked: 0, done: 0 }) });
  const create = useCallback(() => createThreads(control.current), []);
  const now = control.current.read();
  return (
    <Glass className="u-threads" tilt={2} cut={[0, 0, 44, 0]} bevel={13} body={0.4}>
      <div className="unit" ref={box}>
        <Head id="threads" />
        <VizCanvas create={create} label="Ten threads over the last four seconds. Solid blocks are computing, outlined blocks are waiting on I/O." />
        <footer className="readout">
          <div className="pair" role="group" aria-label="Thread mode">
            <button type="button" className="key small" {...PRESS(config.threads === 'platform')} onClick={() => setConfig({ threads: 'platform' })}><span>Pool</span></button>
            <button type="button" className="key small" {...PRESS(config.threads === 'virtual')} onClick={() => setConfig({ threads: 'virtual' })}><span>Virtual</span></button>
          </div>
          <button type="button" className="key small" onClick={() => control.current.burst()}><span>Send a burst</span></button>
          <span className={now.waiting > 14 ? 'gold' : undefined}>Waiting for a thread <b className="num">{now.waiting}</b></span>
        </footer>
      </div>
    </Glass>
  );
}

function Persistence() {
  const box = useRef<HTMLDivElement>(null);
  const { config } = useService(box);
  return (
    <Glass className="u-persistence" tilt={2} cut={[0, 0, 0, 44]} bevel={13} body={0.38}>
      <div className="unit" ref={box}>
        <Head id="persistence" />
        <VizCanvas create={createPersistence} subscribe={subscribeService} label="A cache hit and a database read raced against the same clock, with the connection pool below them." />
        <footer className="readout">
          <button type="button" className="key small" {...PRESS(!config.cache)} onClick={() => setConfig({ cache: !config.cache })}><span>{config.cache ? 'Bypass the cache' : 'Use the cache again'}</span></button>
          <span>Slowed about 1,000 times.</span>
        </footer>
      </div>
    </Glass>
  );
}

function Events() {
  const box = useRef<HTMLDivElement>(null);
  const { config, stats } = useService(box);
  return (
    <Glass className="u-events" tilt={1.8} cut={[44, 0, 0, 0]} bevel={13} body={0.4}>
      <div className="unit" ref={box}>
        <Head id="events" />
        <VizCanvas create={createEvents} subscribe={subscribeService} label="Six Kafka partitions flowing to a consumer group, with a REST and a gRPC contract being called below." />
        <footer className="readout">
          <button type="button" className="key small" {...PRESS(config.consumerDown)} onClick={() => setConfig({ consumerDown: !config.consumerDown })}><span>{config.consumerDown ? 'Start consumer-1' : 'Stop consumer-1'}</span></button>
          <span><b className="num">{compact(stats.events)}</b> events/s</span>
          <span className={stats.lag > 50 ? 'gold' : undefined}>Lag <b className="num">{compact(stats.lag)}</b></span>
        </footer>
      </div>
    </Glass>
  );
}

function Stream() {
  const control = useRef<StreamControl>({ next: () => {} });
  const create = useCallback(() => createStream(control.current), []);
  return (
    <Glass className="u-rules" tilt={2} cut={[0, 0, 0, 44]} bevel={13} body={0.38}>
      <div className="unit">
        <Head id="rules" />
        <VizCanvas create={create} label="A Java rule read one token at a time, with each condition checked against a sample invoice" />
        <footer className="readout">
          <button type="button" className="key small" onClick={() => control.current.next()}><span>Next rule</span></button>
          <span>Example rules, written for this page.</span>
        </footer>
      </div>
    </Glass>
  );
}

export function Craft() {
  const orbit = useMemo(() => () => createOrbit(P.stack), []);
  return (
    <section id="craft" className="craft">
      <div className="mega right" aria-hidden="true"><StageType text="SYSTEMS" fit decorative /></div>
      <header className="head">
        <Index n="03" label="Systems" />
        <Kinetic before="What I do all day, in" accent="working" after="order." />
        <p>The inside of a Java service, running. These panels share one simulation, so a change in one shows up in the others.</p>
      </header>
      <div className="wall">
        <Heap />
        <Threads />
        <Persistence />
        <Events />
        <Stream />
        <Glass className="u-trace" tilt={1.8} cut={[44, 0, 0, 0]} bevel={13} body={0.4}>
          <div className="unit">
            <Head id="trace" />
            <VizCanvas create={createTrace} ownCursor label="A sample request trace under a loupe. The longest step turns out to be 48 separate queries." />
          </div>
        </Glass>
        <div className="u-stack">
          <Head id="stack" />
          <VizCanvas create={orbit} label={`Skills by group. ${P.stack.map((g) => `${g.group}: ${g.items.join(', ')}`).join('. ')}`} drags />
        </div>
      </div>
    </section>
  );
}
