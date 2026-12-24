/** The service mesh: parts, wires and the requests moving along them. Two views draw it. */
import { motion, onTick } from '../engine/ticker';
import { clamp } from '../engine/spring';
import { breaker, config, MODEL, RPS_MIN, topic, weights } from './service';

export type NodeId = 'in' | 'gw' | 'sec' | 'a' | 'b' | 'c' | 'redis' | 'hikari' | 'kafka' | 'primary' | 'replica' | 'consumers';
type Point = [number, number];

/** Centres on a 1 × 1 board: across on wide screens, downwards on narrow ones. */
export const LAYOUT: Record<'wide' | 'tall', Record<NodeId, Point>> = {
  wide: {
    in: [0.062, 0.5], gw: [0.202, 0.5], sec: [0.345, 0.5],
    a: [0.52, 0.14], b: [0.52, 0.5], c: [0.52, 0.86],
    redis: [0.73, 0.14], hikari: [0.73, 0.5], kafka: [0.73, 0.86],
    primary: [0.93, 0.32], replica: [0.93, 0.62], consumers: [0.93, 0.9],
  },
  tall: {
    in: [0.5, 0.06], gw: [0.27, 0.23], sec: [0.73, 0.23],
    a: [0.17, 0.44], b: [0.5, 0.44], c: [0.83, 0.44],
    redis: [0.17, 0.68], hikari: [0.5, 0.68], kafka: [0.83, 0.68],
    primary: [0.17, 0.92], replica: [0.5, 0.92], consumers: [0.83, 0.92],
  },
};
export type Shape = keyof typeof LAYOUT;

/** `bus` shifts the shared vertical run, so wires to different stores do not hide each other. */
const WIRES: [NodeId, NodeId, number][] = [
  ['in', 'gw', 0], ['gw', 'sec', 0],
  ['sec', 'a', 0], ['sec', 'b', 0], ['sec', 'c', 0],
  ['a', 'redis', -1], ['b', 'redis', -1], ['c', 'redis', -1],
  ['a', 'hikari', 0], ['b', 'hikari', 0], ['c', 'hikari', 0],
  ['a', 'kafka', 1], ['b', 'kafka', 1], ['c', 'kafka', 1],
  ['hikari', 'primary', 0], ['hikari', 'replica', 0], ['primary', 'replica', 0],
  ['kafka', 'consumers', 0],
];
const wireOf = new Map<string, [number, boolean]>();
WIRES.forEach(([a, b], i) => {
  wireOf.set(`${a}>${b}`, [i, false]);
  wireOf.set(`${b}>${a}`, [i, true]);
});

function route(shape: Shape, [from, to, bus]: [NodeId, NodeId, number]): Point[] {
  const [x0, y0] = LAYOUT[shape][from];
  const [x1, y1] = LAYOUT[shape][to];
  if (x0 === x1 || y0 === y1) return [[x0, y0], [x1, y1]];
  if (shape === 'wide') {
    const x = (x0 + x1) / 2 + bus * 0.011;
    return [[x0, y0], [x, y0], [x, y1], [x1, y1]];
  }
  const y = (y0 + y1) / 2 + bus * 0.011;
  return [[x0, y0], [x0, y], [x1, y], [x1, y1]];
}
const PATHS = {
  wide: WIRES.map((w) => route('wide', w)),
  tall: WIRES.map((w) => route('tall', w)),
};

/** The same wires as SVG paths, on a 100 × 50 board. */
export const SVG_WIRES = WIRES.map(([from, to], i) => ({
  from, to, d: PATHS.wide[i].map(([x, y], k) => `${k ? 'L' : 'M'}${(x * 100).toFixed(2)} ${(y * 50).toFixed(2)}`).join(' '),
}));

interface Packet {
  plan: NodeId[];
  /** Index in the plan of the part it is leaving. */
  at: number;
  t: number;
  speed: number;
  /** 0 bone, 1 signal. */
  tone: number;
}

export const heat: Record<NodeId, number> = { in: 0, gw: 0, sec: 0, a: 0, b: 0, c: 0, redis: 0, hikari: 0, kafka: 0, primary: 0, replica: 0, consumers: 0 };
const packets: Packet[] = [];
export const flowState = { rerouted: 0, pulses: 0 };
let spawnIn = 0;
/** 0 closed, 1 fully open. The lever on the wire to Java app 2. */
let lever = 0;

const pick = (): NodeId => {
  const r = Math.random();
  return r < weights[0] ? 'a' : r < weights[0] + weights[1] ? 'b' : 'c';
};
const send = (plan: NodeId[], tone = 0, at = 0) => {
  if (packets.length < 190) packets.push({ plan, at, t: 0, speed: 1.25 + Math.random() * 0.5, tone });
};

function request() {
  const over = config.rps - MODEL.limit;
  if (over > 0 && Math.random() < over / config.rps) return send(['in', 'gw', 'sec'], 0);
  const node = pick();
  if (node === 'b' && config.fault && Math.random() < 0.86) return send(['in', 'gw', 'sec', 'b', 'sec', Math.random() < 0.5 ? 'a' : 'c', 'redis']);
  const start: NodeId[] = ['in', 'gw', 'sec', node];
  // Misses and writes are drawn more often than they happen, or you would hardly see one.
  const r = Math.random();
  if (r < 0.17) return send([...start, 'hikari', 'primary']);
  if (!config.cache || r < 0.3) return send([...start, 'hikari', 'replica']);
  send([...start, 'redis']);
}

function arrive(p: Packet): boolean {
  const here = p.plan[p.at + 1];
  heat[here] = Math.min(1, heat[here] + 0.22);
  const next = p.plan[p.at + 2];
  if (here === 'sec' && !next) {
    flowState.pulses++;
    return true;                                    // refused by the limiter
  }
  if (here === 'b' && next === 'sec') {
    p.tone = 1;
    flowState.rerouted++;
  }
  if (here === 'sec' && next === 'b' && breaker.state === 'OPEN') {
    // The breaker opened while it was on its way.
    p.plan = ['sec', Math.random() < 0.5 ? 'a' : 'c', 'redis'];
    p.at = 0;
    p.t = 0;
    p.tone = 1;
    flowState.rerouted++;
    return false;
  }
  if (next === 'hikari' && p.plan[p.at + 3] === 'primary') send([here, 'kafka', 'consumers']);
  if (here === 'primary') send(['primary', 'replica'], 0);
  if (!next) return true;
  p.at++;
  p.t = 0;
  return false;
}

function step(dt: number) {
  lever += ((breaker.state === 'CLOSED' ? 0 : breaker.state === 'OPEN' ? 1 : 0.45) - lever) * (1 - Math.exp(-dt * 9));
  for (const id in heat) heat[id as NodeId] = Math.max(0, heat[id as NodeId] - dt * 1.5);
  if (motion.reduced) return;
  const load = Math.log(config.rps / RPS_MIN) / Math.log(250);
  spawnIn -= dt;
  while (spawnIn <= 0) {
    spawnIn += 1 / (7 + load * 34);
    request();
  }
  for (let i = packets.length - 1; i >= 0; i--) {
    const p = packets[i];
    p.t += dt * p.speed * 1.35;
    if (p.t >= 1 && arrive(p)) packets.splice(i, 1);
  }
}

let viewers = 0;
let stop: (() => void) | null = null;
/** The flow only runs while something is drawing it. */
export function watchFlow(): () => void {
  if (viewers++ === 0) {
    stop = onTick(step, 20);
    if (!packets.length) {
      const still = motion.reduced;
      for (let i = 0; i < 26; i++) request();
      packets.forEach((p, i) => {
        p.at = still ? i % Math.max(1, p.plan.length - 1) : 0;
        p.t = still ? 0.15 + ((i * 0.37) % 0.7) : Math.random();
      });
    }
  }
  return () => {
    if (--viewers === 0) stop?.();
  };
}

/** x0, y0, x1, y1, width, strength, tone (-1 steel, 0 bone, 1 signal), fade (1 = comet tail). */
export type Emit = (x0: number, y0: number, x1: number, y1: number, w: number, a: number, tone: number, fade: number) => void;

/** Everything on the board as straight segments, in the pixels of `r`. */
export function drawFlow(shape: Shape, r: { left: number; top: number; width: number; height: number }, emit: Emit, wire = 1) {
  const X = (x: number) => r.left + x * r.width;
  const Y = (y: number) => r.top + y * r.height;
  const paths = PATHS[shape];
  WIRES.forEach(([from, to], i) => {
    const pts = paths[i];
    const dead = (from === 'b' || to === 'b') && breaker.state === 'OPEN';
    const quiet = to === 'consumers' && topic.moving > 0;
    const alpha = (dead ? 0.09 : quiet ? 0.12 : 0.24) * wire;
    for (let k = 0; k < pts.length - 1; k++) {
      let [x0, y0] = [X(pts[k][0]), Y(pts[k][1])];
      const [x1, y1] = [X(pts[k + 1][0]), Y(pts[k + 1][1])];
      const last = k === pts.length - 2;
      if (from === 'sec' && last && shape === 'wide') {
        // A contact in the wire to each replica. The one to Java app 2 lifts when its breaker opens.
        const open = to === 'b' ? lever : 0;
        const a = x0 + (x1 - x0) * (to === 'b' ? 0.42 : 0.2);
        const len = Math.min(30, (x1 - x0) * 0.2);
        const angle = open * 0.62;
        emit(x0, y0, a, y0, 1, alpha, -1, 0);
        emit(a, y0, a + Math.cos(angle) * len, y0 - Math.sin(angle) * len, open > 0.05 ? 2.4 : 1.6, 0.4 + open * 0.6, open > 0.05 ? 1 : 0, 0);
        emit(a - 3, y0, a + 3, y0, 6, 0.75, open > 0.05 ? 1 : 0, 0);
        emit(a + len - 3, y0, a + len + 3, y0, 6, 0.75, open > 0.05 ? 1 : 0, 0);
        x0 = a + len;
      }
      emit(x0, y0, x1, y1, 1, alpha, -1, 0);
    }
  });

  const TAIL = clamp(Math.max(r.width, r.height) * 0.055, 16, 62);
  for (const p of packets) {
    const found = wireOf.get(`${p.plan[p.at]}>${p.plan[p.at + 1]}`);
    if (!found) continue;
    const [index, back] = found;
    const pts = paths[index];
    let total = 0;
    const px = pts.map(([x, y]) => [X(x), Y(y)] as Point);
    for (let k = 1; k < px.length; k++) total += Math.abs(px[k][0] - px[k - 1][0]) + Math.abs(px[k][1] - px[k - 1][1]);
    const head = (back ? 1 - p.t : p.t) * total;
    const tail = clamp(head + (back ? TAIL : -TAIL), 0, total);
    const lo = Math.min(head, tail);
    const hi = Math.max(head, tail);
    let run = 0;
    for (let k = 1; k < px.length; k++) {
      const [ax, ay] = px[k - 1];
      const [bx, by] = px[k];
      const len = Math.abs(bx - ax) + Math.abs(by - ay);
      const s = Math.max(lo, run);
      const e = Math.min(hi, run + len);
      if (e > s && len > 0) {
        const at = (d: number): Point => [ax + ((bx - ax) * (d - run)) / len, ay + ((by - ay) * (d - run)) / len];
        const [q0, q1] = back ? [at(e), at(s)] : [at(s), at(e)];
        const lead = back ? s <= lo : e >= hi;
        emit(q0[0], q0[1], q1[0], q1[1], 2.6, lead ? 1 : 0.4, p.tone, lead ? 1 : 0);
      }
      run += len;
    }
  }
}
