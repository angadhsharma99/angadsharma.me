import { useEffect, useRef, useState } from 'react';
import { Glass } from '../glass/Glass';
import { whileSeen } from '../engine/sight';
import { addBeams } from '../engine/stage';
import { onTick, PRIORITY } from '../engine/ticker';
import { grid } from '../engine/grid';
import type { Cut } from '../engine/lensmap';
import { drawFlow, LAYOUT, watchFlow, type Emit, type NodeId, type Shape } from '../jvm/flow';
import { APPS, compact, MODEL, ms, type Snapshot } from '../jvm/service';
import { useService } from '../jvm/useService';
import { LAYERS } from '../engineering';
import { strokeWith } from '../viz/flow2d';
import { Index, Kinetic } from '../ui/Kinetic';
import { Scramble } from '../ui/Scramble';
import { useApp } from '../ui/app';

const NODES = Object.keys(LAYERS) as NodeId[];
const REPLICA: Partial<Record<NodeId, number>> = { a: 0, b: 1, c: 2 };
const CUTS: Partial<Record<NodeId, Cut>> = { in: [16, 0, 0, 16], primary: [0, 16, 0, 0], consumers: [0, 0, 16, 0] };
const nameOf = (id: NodeId) => {
  const copy = REPLICA[id];
  return copy === undefined ? LAYERS[id].short : APPS[copy];
};

/** The one number worth knowing about each part, right now. */
function reading(id: NodeId, { config, stats, breaker, weights, alive }: Snapshot): [text: string, alarm: boolean, short?: string] {
  switch (id) {
    case 'in': return [`${compact(config.rps)} req/s`, false];
    case 'gw': return [breaker.state === 'CLOSED' ? 'breaker closed' : breaker.state === 'OPEN' ? 'breaker open' : 'half-open', breaker.state !== 'CLOSED', breaker.state === 'CLOSED' ? 'closed' : breaker.state === 'OPEN' ? 'open' : 'half-open'];
    case 'sec': return stats.shed > 500 ? [`429 ${compact(stats.shed)}/s`, true] : ['0 refused', false];
    case 'redis': return config.cache ? [`${MODEL.hitRate * 100}% hits`, false] : ['bypassed', true];
    case 'hikari': return [`${Math.round(stats.poolActive)}/${MODEL.pool} busy`, stats.poolActive > MODEL.pool * 0.95];
    case 'kafka': return [`${compact(stats.events)}/s`, false];
    case 'primary': return [`${compact(stats.events)} writes/s`, false, `${compact(stats.events)} w/s`];
    case 'replica': return [`${compact(stats.served * (1 - MODEL.writeShare) * (config.cache ? 1 - MODEL.hitRate : 1))} reads/s`, false, `${compact(stats.served * (1 - MODEL.writeShare) * (config.cache ? 1 - MODEL.hitRate : 1))} r/s`];
    case 'consumers': return alive.includes(false) ? ['2 of 3 running', true, '2 of 3'] : [`lag ${compact(stats.lag)}`, stats.lag > 50];
    default: {
      if (id === 'b' && breaker.state === 'OPEN') return ['out of rotation', true, 'out'];
      if (id === 'b' && config.fault) return ['timing out', true, 'timeout'];
      const share = compact(stats.served * weights[REPLICA[id] ?? 0]);
      return [`${share} req/s`, false, `${share}/s`];
    }
  }
}

function Node({ id, picked, onPick, state }: { id: NodeId; picked: boolean; onPick: (id: NodeId) => void; state: Snapshot }) {
  const [text, alarm, short] = reading(id, state);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const [wx, wy] = LAYOUT.wide[id];
  const [tx, ty] = LAYOUT.tall[id];
  return (
    <Glass className={`mesh-node n-${id}${picked ? ' on' : ''}${alarm ? ' alarm' : ''}`} cut={CUTS[id] ?? [0, 0, 0, 0]} bevel={9} thickness={52} frost={0.22} body={0.58} tilt={5}
      style={{ '--wx': `${wx * 100}%`, '--wy': `${wy * 100}%`, '--tx': `${tx * 100}%`, '--ty': `${ty * 100}%` } as React.CSSProperties}>
      <button type="button" aria-pressed={picked} aria-controls="layer-note" data-cue="Inspect"
        onClick={() => onPick(id)} onFocus={() => onPick(id)}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') timer.current = window.setTimeout(() => onPick(id), 110); }}
        onPointerLeave={() => clearTimeout(timer.current)}>
        <strong>{nameOf(id)}</strong><span className={short ? 'long' : undefined}>{text}</span>{short && <span className="short" aria-hidden="true">{short}</span>}
      </button>
    </Glass>
  );
}

export function Mesh() {
  const app = useApp();
  const box = useRef<HTMLElement>(null);
  const state = useService(box);
  const board = useRef<HTMLDivElement>(null);
  const flat = useRef<HTMLCanvasElement>(null);
  const [picked, setPicked] = useState<NodeId>('a');
  const note = LAYERS[picked];

  useEffect(() => {
    const el = board.current;
    const canvas = flat.current;
    if (!el || !canvas) return;
    const shape = (): Shape => grid.mesh;
    let unwatch: (() => void) | null = null;
    let out: Float32Array = new Float32Array(0);
    let count = 0;
    let limit = 0;
    const emit: Emit = (x0, y0, x1, y1, w, a, tone, fade) => {
      if (count >= limit) return;
      out.set([x0, y0, x1, y1, w * grid.unit, a, tone, fade], count++ * 8);
    };
    const removeBeams = addBeams({
      el,
      visible: false,
      write(target, room) {
        out = target;
        count = 0;
        limit = room;
        drawFlow(shape(), el.getBoundingClientRect(), emit);
        return count;
      },
    });
    // Without WebGL the same drawing goes onto a plain canvas behind the slabs.
    let ctx: CanvasRenderingContext2D | null = null;
    let stop: (() => void) | null = null;
    const paint = () => {
      if (document.documentElement.dataset.gl !== 'off') return;
      ctx ??= canvas.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      drawFlow(shape(), { left: 0, top: 0, width: w, height: h }, strokeWith(ctx));
    };
    const unsee = whileSeen(el, (seen) => {
      if (seen && !unwatch) {
        unwatch = watchFlow();
        stop = onTick(paint, PRIORITY.viz);
      } else if (!seen && unwatch) {
        unwatch();
        unwatch = null;
        stop?.();
        stop = null;
      }
    }, { rootMargin: '120px' });
    return () => {
      unsee();
      removeBeams();
      unwatch?.();
      stop?.();
    };
  }, []);

  const { stats, breaker } = state;
  return (
    <section id="mesh" className="mesh-section" ref={box}>
      <header className="head">
        <Index n="00.A" label="Service mesh" />
        <Kinetic before="How a request gets its" accent="answer" after="." />
        <p>A simulated Java service on the stack from my profile. Three identical copies of the app share the traffic, so if one fails the others keep answering. Pick a part to see how I’d design it.</p>
      </header>

      <p className="mesh-live">
        <span>p50 <b>{ms(stats.p50)}</b></span><span>p99 <b className={stats.p99 > 60 ? 'hot' : undefined}>{ms(stats.p99)}</b></span>
        <span>In flight <b>{compact(stats.inflight)}</b></span><span>Breaker <b className={breaker.state !== 'CLOSED' ? 'hot' : undefined}>{breaker.state}</b></span>
        <button type="button" className="key small" onClick={() => app.go('chaos')}><span>Break something</span></button>
      </p>

      <div className="mesh" ref={board} data-arrows role="group" aria-label="Service mesh. Clients, gateway, limiter, three copies of a Java app, Redis, connection pool, Kafka, two databases and a consumer group.">
        <canvas ref={flat} className="mesh-flat" aria-hidden="true" />
        {NODES.map((id) => <Node key={id} id={id} picked={picked === id} onPick={setPicked} state={state} />)}
      </div>

      <Glass className="layer" cut={[0, 0, 0, 34]} bevel={12} body={0.4} tilt={1}>
        <div className="layer-in" id="layer-note">
          <div className="layer-top">
            <h3>{note.name}</h3>
            <p>{note.lead}</p>
            <p className="layer-source"><i className="sig-block" aria-hidden="true" />{note.source}</p>
          </div>
          <dl>
            {note.rows.map(([k, v]) => <div key={k}><dt><Scramble text={k} on="view" seconds={0.35} key={picked + k} /></dt><dd>{v}</dd></div>)}
          </dl>
        </div>
      </Glass>
    </section>
  );
}
