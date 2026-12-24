/**
 * One simulated Java service. The mesh, the JVM panels, the chaos bay and the Actuator console all
 * read this object, so a breaker that trips in one place has tripped everywhere.
 *
 * It is a small queueing model, not a recording. Load, threads, connections and memory follow
 * Little's law and a standard waiting-time approximation. Every constant is in MODEL.
 */
import { onTick } from '../engine/ticker';
import { whenIdle } from '../engine/idle';
import { clamp } from '../engine/spring';

export type ThreadMode = 'platform' | 'virtual';
export type Collector = 'G1' | 'ZGC';
export type BreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';
export type Level = 'INFO' | 'WARN' | 'ERROR';

export const MODEL = {
  replicas: 3,
  cores: 32,
  /** Milliseconds each request spends computing, calling another service, and reading the cache. */
  cpuMs: 0.18,
  remoteMs: 6,
  cacheMs: 0.4,
  hitRate: 0.94,
  readMs: 1.6,
  writeMs: 3.5,
  writeShare: 0.04,
  /** Tomcat's default worker pool, per replica. */
  platformThreads: 200,
  /** HikariCP connections, per replica. */
  pool: 40,
  /** The rate limiter lets this many requests a second through. */
  limit: 220_000,
  requestKb: 40,
  timeoutMs: 1000,
  heapMb: 4096,
  edenMb: 1536,
  survivorMb: 256,
  oldMb: 2304,
  liveMb: 620,
  /** G1 starts marking when the old generation passes this share of the heap (its default). */
  ihop: 0.45,
  /** Resilience4j: sliding window, failure threshold and half-open probes are its defaults. */
  window: 100,
  threshold: 50,
  probes: 10,
  /** Its default wait is 60 seconds. Shortened, so you can watch it recover. */
  openSeconds: 5,
  partitions: 6,
  consumerRate: 4200,
} as const;

export const RPS_MIN = 1_000;
export const RPS_MAX = 250_000;

export interface Config {
  rps: number;
  threads: ThreadMode;
  cache: boolean;
  gc: Collector;
  /** A fault in Java app 2: most of its calls time out. */
  fault: boolean;
  /** One Kafka consumer switched off by hand. */
  consumerDown: boolean;
}

export interface Stats {
  served: number;
  shed: number;
  errors: number;
  p50: number;
  p95: number;
  p99: number;
  inflight: number;
  /** Requests waiting for a thread, a core or a connection. */
  queue: number;
  threads: number;
  poolActive: number;
  poolWaiting: number;
  readMs: number;
  heap: number;
  eden: number;
  survivor: number;
  old: number;
  gcCount: number;
  pause: number;
  events: number;
  lag: number;
}

export interface LogLine {
  id: number;
  at: Date;
  thread: string;
  level: Level;
  logger: string;
  text: string;
}

export const CONFIG_DEFAULTS: Config = { rps: 40_000, threads: 'virtual', cache: true, gc: 'G1', fault: false, consumerDown: false };

export const config: Config = { ...CONFIG_DEFAULTS };
export const stats: Stats = {
  served: 0, shed: 0, errors: 0, p50: 0, p95: 0, p99: 0, inflight: 0, queue: 0, threads: 0, poolActive: 0, poolWaiting: 0,
  readMs: 0, heap: 0, eden: 300, survivor: 20, old: MODEL.liveMb, gcCount: 0, pause: 0, events: 0, lag: 0,
};
export const breaker = {
  state: 'CLOSED' as BreakerState,
  /** Seconds in the current state. */
  since: 0,
  /** Last outcomes: 1 failed, 0 succeeded, -1 not filled yet. */
  window: new Int8Array(MODEL.window).fill(0),
  head: 0,
  failureRate: 0,
  probes: [] as boolean[],
  notPermitted: 0,
};
/** The three copies of the same Java app: how they read on the page, and in logs and JSON. */
export const APPS = ['Java app 1', 'Java app 2', 'Java app 3'] as const;
export const APP_IDS = ['java-app-1', 'java-app-2', 'java-app-3'] as const;
/** Share of traffic each copy gets. */
export const weights = [1 / 3, 1 / 3, 1 / 3];

export const collection = {
  /** 0–1 while the collection wave crosses Eden. 1 when idle. */
  wave: 1,
  /** Eden cells in use when it started. */
  from: 0,
  promoted: 0,
  marking: false,
};

export const topic = {
  end: new Float64Array(MODEL.partitions).map((_, i) => 48_200 + i * 731),
  committed: new Float64Array(MODEL.partitions).map((_, i) => 48_200 + i * 731),
  /** Which consumer owns each partition. -1 while it is changing hands. */
  owner: Int8Array.from([0, 0, 1, 1, 2, 2]),
  alive: [true, true, true],
  /** Seconds left in the current rebalance. */
  moving: 0,
};

/** Ten samples a second, newest last once unrolled from `head`. */
export const SAMPLES = 240;
export const history = {
  head: 0,
  heap: new Float32Array(SAMPLES),
  p99: new Float32Array(SAMPLES),
  pause: new Float32Array(SAMPLES),
  open: new Uint8Array(SAMPLES),
};

// ---------------------------------------------------------------- logs

const LOG_LIMIT = 80;
export let logs: readonly LogLine[] = [];
let logId = 0;
let quiet = true;

const worker = () => (config.threads === 'virtual' ? `virtual-exec-${1 + Math.floor(Math.random() * 96)}` : `http-nio-8080-exec-${1 + Math.floor(Math.random() * MODEL.platformThreads)}`);

export function log(level: Level, logger: string, text: string, thread = worker()) {
  if (quiet) return;
  logs = [...logs.slice(-(LOG_LIMIT - 1)), { id: ++logId, at: new Date(), thread, level, logger, text }];
  dirty = true;
}
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
export const formatLog = (l: LogLine) => `${clock(l.at)} [ ${l.thread} ] ${l.level.padEnd(5)} ${l.logger} — ${l.text}`;

// ---------------------------------------------------------------- store for React

export interface Snapshot {
  config: Config;
  stats: Stats;
  breaker: { state: BreakerState; failureRate: number; since: number; notPermitted: number };
  weights: number[];
  alive: boolean[];
  logs: readonly LogLine[];
}
const take = (): Snapshot => ({
  config: { ...config },
  stats: { ...stats },
  breaker: { state: breaker.state, failureRate: breaker.failureRate, since: breaker.since, notPermitted: breaker.notPermitted },
  weights: [...weights],
  alive: [...topic.alive],
  logs,
});
const listeners = new Set<() => void>();
let dirty = false;
let sincePublish = 0;
let snapshot = take();
export const getService = () => snapshot;
export const subscribeService = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
function publish() {
  snapshot = take();
  sincePublish = 0;
  dirty = false;
  listeners.forEach((fn) => fn());
}

// ---------------------------------------------------------------- controls

export const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(Math.round(n)));
export const ms = (v: number) => `${v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(1) : Math.round(v)} ms`;

export function setConfig(patch: Partial<Config>) {
  const before = { ...config };
  Object.assign(config, patch);
  config.rps = clamp(Math.round(config.rps), RPS_MIN, RPS_MAX);
  if (before.threads !== config.threads) log('INFO', 'ServerConfig', config.threads === 'virtual' ? 'spring.threads.virtual.enabled=true | one thread per request' : `server.tomcat.threads.max=${MODEL.platformThreads} | platform pool`, 'main');
  if (before.cache !== config.cache) log(config.cache ? 'INFO' : 'WARN', 'CacheManager', config.cache ? 'Redis cache active | reads served from memory first' : 'Redis cache bypassed | every read goes to the database');
  if (before.gc !== config.gc) log('INFO', 'gc', config.gc === 'ZGC' ? 'Using The Z Garbage Collector' : 'Using G1', 'main');
  if (before.fault !== config.fault) log(config.fault ? 'ERROR' : 'INFO', APP_IDS[1], config.fault ? `Fault injected | calls to ${APP_IDS[1]} are timing out` : `Fault cleared | ${APP_IDS[1]} is answering again`);
  publish();
}

export function resetService() {
  setConfig(CONFIG_DEFAULTS);
  if (breaker.state !== 'CLOSED') transition('CLOSED', 'reset by hand');
  publish();
}

/** Resilience4j's transitionToOpenState(), by hand. */
export function tripBreaker() {
  if (breaker.state === 'OPEN') breaker.since = 0;
  else transition('OPEN', 'fallback engaged');
  publish();
}

function transition(to: BreakerState, why: string) {
  const from = breaker.state;
  breaker.state = to;
  breaker.since = 0;
  if (to === 'OPEN') {
    if (from === 'CLOSED') surge = 1;
    log('WARN', 'CircuitBreaker', `Transition ${from} -> OPEN | ${why}`);
    log('INFO', 'LoadBalancer', `${APP_IDS[1]} out of rotation | the other two take 50% each`);
  } else if (to === 'HALF_OPEN') {
    breaker.probes = [];
    probeIn = 0.3;
    log('INFO', 'CircuitBreaker', `Transition ${from} -> HALF_OPEN | ${why}`);
  } else {
    breaker.window.fill(-1);
    breaker.head = 0;
    breaker.failureRate = 0;
    breaker.notPermitted = 0;
    log('INFO', 'CircuitBreaker', `Transition ${from} -> CLOSED | ${why}`);
    log('INFO', 'LoadBalancer', `${APP_IDS[1]} back in rotation | 33% each`);
  }
  dirty = true;
}

// ---------------------------------------------------------------- physics

let surge = 0;
let illness = 0;
let backlog = 0;
let sampleIn = 0;
let callIn = 0;
let probeIn = 0;
let accessIn = 1;
let saturated = '';
let shedding = false;

/** Mean wait in a queue with `c` servers at utilisation `rho` (Sakasegawa's approximation). */
const waiting = (service: number, c: number, rho: number) => {
  const r = Math.min(rho, 0.985);
  return (service * Math.pow(r, Math.sqrt(2 * (c + 1)) - 1)) / (c * (1 - r));
};
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);

function stepBreaker(dt: number) {
  breaker.since += dt;
  const failing = 0.86 * illness;
  if (breaker.state === 'CLOSED') {
    // The window records a sample of calls, slowed down enough to watch it fill.
    for (callIn -= dt; callIn <= 0; callIn += 1 / 70) {
      breaker.window[breaker.head] = Math.random() < failing ? 1 : 0;
      breaker.head = (breaker.head + 1) % MODEL.window;
    }
    let failed = 0;
    let seen = 0;
    for (const v of breaker.window) {
      if (v >= 0) seen++;
      if (v === 1) failed++;
    }
    breaker.failureRate = seen ? (failed / seen) * 100 : 0;
    if (seen >= MODEL.window && breaker.failureRate >= MODEL.threshold) transition('OPEN', `failure rate ${breaker.failureRate.toFixed(0)}% | fallback engaged`);
  } else if (breaker.state === 'OPEN') {
    breaker.notPermitted += (stats.served / 3) * dt;
    if (breaker.since >= MODEL.openSeconds) transition('HALF_OPEN', `${MODEL.probes} trial calls permitted`);
  } else {
    probeIn -= dt;
    if (probeIn <= 0) {
      probeIn = 0.2;
      const ok = Math.random() >= failing;
      breaker.probes.push(ok);
      const failed = breaker.probes.filter((p) => !p).length;
      breaker.failureRate = (failed / breaker.probes.length) * 100;
      if (breaker.probes.length >= MODEL.probes) {
        if (breaker.failureRate >= MODEL.threshold) transition('OPEN', `trial calls failed ${failed}/${MODEL.probes}`);
        else transition('CLOSED', `trial calls passed ${MODEL.probes - failed}/${MODEL.probes}`);
      }
      dirty = true;
    }
  }
  const b = breaker.state === 'CLOSED' ? 1 / 3 : breaker.state === 'HALF_OPEN' ? 0.02 : 0;
  const k = ease(dt, 5);
  weights[1] += (b - weights[1]) * k;
  weights[0] = weights[2] = (1 - weights[1]) / 2;
}

function stepHeap(dt: number, rate: number, held: number) {
  const s = stats;
  // Retried calls after a trip allocate on top of the normal traffic for a second or two.
  const alloc = 20 + (rate * weights[0] * MODEL.requestKb * (1 + surge * 1.6)) / 1024;
  s.eden += alloc * dt;
  if (collection.wave < 1) collection.wave = Math.min(1, collection.wave + dt * Math.max(1.5, (alloc / MODEL.edenMb) * 1.8));
  history.pause[history.head] = Math.max(history.pause[history.head], 0);
  if (s.eden >= MODEL.edenMb) {
    const before = s.eden + s.survivor + s.old;
    collection.from = s.eden;
    collection.wave = 0;
    // What is still in use survives. A backlog keeps more alive, and what does not fit is promoted early.
    const live = 18 + held * 0.9;
    const spill = Math.max(0, live - MODEL.survivorMb);
    collection.promoted = s.survivor * 0.16 + Math.min(spill, 380);
    s.survivor = Math.min(live, MODEL.survivorMb);
    s.old = Math.min(MODEL.oldMb, s.old + collection.promoted);
    s.eden = 0;
    s.gcCount++;
    s.pause = config.gc === 'ZGC' ? 0.06 + Math.random() * 0.1 : 2.1 + s.survivor * 0.034 + Math.random() * 0.7;
    history.pause[history.head] = s.pause;
    const after = s.survivor + s.old;
    const m = (v: number) => `${Math.round(v)}M`;
    const pct = (v: number) => `${Math.round((v / MODEL.heapMb) * 100)}%`;
    if (gcLogIn <= 0) {
      gcLogIn = 1.6;
      log('INFO', 'gc', config.gc === 'ZGC'
        ? `GC(${s.gcCount}) Minor Collection (Allocation Rate) ${m(before)}(${pct(before)})->${m(after)}(${pct(after)}) | pause ${s.pause.toFixed(3)}ms`
        : `GC(${s.gcCount}) Pause Young (Normal) (G1 Evacuation Pause) ${m(before)}->${m(after)}(${MODEL.heapMb}M) ${s.pause.toFixed(3)}ms`, 'gc-worker-0');
    }
  }
  gcLogIn -= dt;
  if (!collection.marking && s.old > MODEL.heapMb * MODEL.ihop) {
    collection.marking = true;
    log('INFO', 'gc', config.gc === 'ZGC' ? 'Major Collection (Proactive) | old generation, concurrent' : 'Concurrent Mark Cycle | old generation past 45% of the heap', 'gc-conc-0');
  }
  if (collection.marking) {
    s.old = Math.max(MODEL.liveMb, s.old - 620 * dt);
    if (s.old <= MODEL.liveMb + 1) collection.marking = false;
  }
  s.heap = s.eden + s.survivor + s.old;
  return alloc;
}
let gcLogIn = 0;

function stepTopic(dt: number) {
  const alive = [true, !(config.consumerDown || illness > 0.55), true];
  if (alive[1] !== topic.alive[1]) {
    topic.alive = alive;
    topic.moving = 1.1;
    topic.owner[2] = topic.owner[3] = -1;
    log(alive[1] ? 'INFO' : 'WARN', 'ConsumerCoordinator', alive[1] ? 'Rebalance | consumer-1 rejoined the group' : 'Rebalance | consumer-1 left the group, partitions 2 and 3 revoked', 'kafka-coordinator');
  }
  if (topic.moving > 0) {
    topic.moving -= dt;
    if (topic.moving <= 0) {
      if (alive[1]) topic.owner.set([1, 1], 2);
      else topic.owner.set([0, 2], 2);
      log('INFO', 'ConsumerCoordinator', alive[1] ? 'Partitions assigned | 2 each' : 'Partitions assigned | consumer-0 [0, 1, 2] consumer-2 [3, 4, 5]', 'kafka-coordinator');
    }
  }
  stats.events = stats.served * MODEL.writeShare;
  const owned = [0, 0, 0];
  topic.owner.forEach((o) => o >= 0 && owned[o]++);
  let lag = 0;
  for (let p = 0; p < MODEL.partitions; p++) {
    topic.end[p] += (stats.events / MODEL.partitions) * dt * (1 + 0.12 * Math.sin(p * 2.1));
    const o = topic.owner[p];
    const behind = topic.end[p] - topic.committed[p];
    if (o >= 0) topic.committed[p] += Math.min(behind, (MODEL.consumerRate / owned[o]) * dt);
    lag += topic.end[p] - topic.committed[p];
  }
  stats.lag = lag;
}

function step(dt: number) {
  const M = MODEL;
  const s = stats;
  illness += ((config.fault ? 1 : 0) - illness) * ease(dt, 2.2);
  surge *= Math.exp(-dt / 0.9);
  stepBreaker(dt);

  // Demand, per second, on the busiest replica.
  const rate = Math.min(config.rps, M.limit);
  const shed = config.rps - rate;
  const busiest = Math.max(...weights);
  const arrive = rate * busiest;

  const cpu = M.cpuMs * (config.gc === 'ZGC' ? 1.1 : 1);   // concurrent collection is paid for in cores
  const miss = config.cache ? 1 - M.hitRate : 1;
  const db = (1 - M.writeShare) * miss * M.readMs + M.writeShare * M.writeMs;
  const poolRho = (arrive * db) / 1000 / M.pool;
  const poolWait = waiting(db, M.pool, poolRho);
  const hold = cpu + M.remoteMs + (config.cache ? M.cacheMs : 0) + db + poolWait;
  const cpuRho = (arrive * cpu) / 1000 / M.cores;
  const threadRho = config.threads === 'platform' ? (arrive * hold) / 1000 / M.platformThreads : 0;
  const wait = waiting(cpu, M.cores, cpuRho) + (config.threads === 'platform' ? waiting(hold, M.platformThreads, threadRho) : 0);

  // What one replica can finish in a second, and what is stopping it doing more.
  const limits: [string, number][] = [['cpu', (M.cores / cpu) * 1000], ['pool', (M.pool / db) * 1000]];
  if (config.threads === 'platform') limits.push(['threads', (M.platformThreads / (hold - poolWait)) * 1000]);
  const [why, capacity] = limits.reduce((a, b) => (b[1] < a[1] ? b : a));

  backlog += (arrive - capacity) * dt;
  const most = (capacity * M.timeoutMs) / 1000;
  const refused = backlog > most ? arrive - capacity : 0;
  backlog = clamp(backlog, 0, most);
  const queueMs = (backlog / capacity) * 1000;

  const alloc = stepHeap(dt, Math.min(rate, capacity / busiest), ((arrive * hold) / 1000 + backlog + surge * 11_000) * (M.requestKb / 1024));
  const paused = (s.pause / 1000) / (M.edenMb / alloc);     // share of time spent in pauses
  const tail = s.pause * Math.min(1, paused / 0.01);

  const sick = weights[1] * illness;
  const k = ease(dt, 6);
  const to = (key: keyof Stats, v: number) => (s[key] += (v - s[key]) * k);
  to('p50', hold + wait + queueMs * 0.96 + surge * 5);
  to('p95', hold * 1.42 + wait * 3 + queueMs + surge * 80 + sick * 420 + tail * 0.4);
  to('p99', hold * 1.86 + wait * 4.6 + queueMs * 1.04 + surge * 190 + sick * 780 + tail);
  to('served', Math.min(rate, capacity / busiest));
  to('shed', shed);
  to('errors', refused / busiest + rate * sick * 0.86 * (breaker.state === 'CLOSED' ? 1 : 0));
  to('queue', backlog);
  to('inflight', (Math.min(rate, capacity / busiest) * hold) / 1000 + backlog * M.replicas);
  to('threads', config.threads === 'platform' ? Math.min(M.platformThreads, (arrive * hold) / 1000 + (backlog > 0 ? M.platformThreads : 0)) : (arrive * hold) / 1000 + backlog);
  to('poolActive', Math.min(M.pool, poolRho * M.pool));
  to('poolWaiting', why === 'pool' ? backlog : 0);
  to('readMs', config.cache ? M.cacheMs + miss * (M.readMs + poolWait) : M.readMs + poolWait + (why === 'pool' ? queueMs : 0));
  stepTopic(dt);

  // Say so once, when something starts and when it stops.
  const now = backlog > most * 0.4 ? why : backlog < 1 ? '' : saturated;
  if (now !== saturated) {
    if (now === 'pool') log('ERROR', 'HikariPool', `HikariPool-1 - Connection is not available, request timed out after ${M.timeoutMs}ms (total=${M.pool}, active=${M.pool}, idle=0, waiting=${Math.round(backlog)})`);
    else if (now === 'threads') log('ERROR', 'ThreadPool', `All ${M.platformThreads} workers busy | ${compact(backlog)} requests waiting, new ones time out`);
    else if (now === 'cpu') log('ERROR', 'Scheduler', `Run queue growing | ${M.cores} cores fully busy`);
    else log('INFO', 'Service', 'Queue drained | latency back to normal');
    saturated = now;
  }
  if (shed > 0 !== shedding) {
    shedding = shed > 0;
    log(shedding ? 'WARN' : 'INFO', 'RateLimiter', shedding ? `429 Too Many Requests | limit ${compact(M.limit)}/s, refusing ${compact(shed)}/s` : 'Under the limit again | nothing refused');
  }
  accessIn -= dt;
  if (accessIn <= 0) {
    accessIn = 2.2 + Math.random() * 1.6;
    const [verb, path, code] = ACCESS[Math.floor(Math.random() * ACCESS.length)];
    log('INFO', 'RequestLog', `${verb} ${path} ${code} | ${ms(s.p50 * (0.8 + Math.random() * 0.5))} trace=${hex(8)}`);
  }

  sampleIn -= dt;
  if (sampleIn <= 0) {
    sampleIn += 0.1;
    history.head = (history.head + 1) % SAMPLES;
    history.heap[history.head] = s.heap;
    history.p99[history.head] = s.p99;
    history.pause[history.head] = 0;
    history.open[history.head] = breaker.state === 'CLOSED' ? 0 : 1;
  }
}

const ACCESS: [string, string, number][] = [['GET', '/v1/invoices/{id}', 200], ['GET', '/v1/customers/{id}', 200], ['POST', '/v1/payments', 201], ['GET', '/v1/invoices?due=today', 200], ['PATCH', '/v1/invoices/{id}', 200]];
export const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(Math.ceil(n / 2))), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, n);

/** Runs with the page. The charts are pre-filled, so nobody meets an empty one. */
export function warmUp() {
  if (!quiet) return;
  for (let i = 0; i < 900; i++) step(1 / 30);
  quiet = false;
  log('INFO', 'Application', 'Started simulated service | 3 replicas, 6 partitions', 'main');
  publish();
}

export function startService(): () => void {
  let stop: (() => void) | null = null;
  const wait = whenIdle(() => {
    warmUp();
    stop = onTick((dt) => {
      step(dt);
      sincePublish += dt;
      if (sincePublish > 0.25 || dirty) publish();
    });
  });
  return () => {
    wait();
    stop?.();
  };
}
