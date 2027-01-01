/**
 * The endpoints behind the console. There is no server: each handler runs in this page and answers
 * from PROFILE_DATA or from the simulated service. The compute time in the headers is measured.
 */
import { FULL_NAME, PROFILE_DATA as P, yearsSince } from '../profile';
import { APP_IDS, breaker, config, hex, log, MODEL, stats, topic, warmUp, weights } from './service';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export interface Endpoint {
  id: string;
  path: string;
  about: string;
  handle: () => { status: number; type: string; body: Json };
}
export interface Reply {
  path: string;
  status: number;
  reason: string;
  headers: [string, string][];
  body: string;
  id: number;
}

const ACTUATOR = 'application/vnd.spring-boot.actuator.v3+json';
const API = 'application/json';
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const up = (details: { [key: string]: Json }): Json => ({ status: 'UP', details });

export const ENDPOINTS: Endpoint[] = [
  {
    id: 'health', path: '/actuator/health', about: 'Database, cache, broker, disk, breakers',
    handle() {
      const starved = stats.poolWaiting > 200;
      const state = breaker.state;
      return {
        status: starved ? 503 : 200, type: ACTUATOR,
        body: {
          status: starved ? 'DOWN' : 'UP',
          components: {
            db: starved
              ? { status: 'DOWN', details: { database: 'PostgreSQL', error: `HikariPool-1 - Connection is not available, request timed out after ${MODEL.timeoutMs}ms` } }
              : up({ database: 'PostgreSQL', validationQuery: 'isValid()' }),
            cache: up({ store: 'Redis', mode: config.cache ? 'ACTIVE' : 'BYPASS', hitRate: config.cache ? MODEL.hitRate : 0 }),
            broker: up({ kind: 'Kafka', partitions: MODEL.partitions, consumers: topic.alive.filter(Boolean).length, lag: Math.round(stats.lag) }),
            diskSpace: up({ total: 107374182400, free: 81604378624, threshold: 10485760, exists: true }),
            circuitBreakers: {
              status: state === 'CLOSED' ? 'UP' : 'UNKNOWN',
              details: {
                [APP_IDS[1]]: {
                  status: state === 'CLOSED' ? 'UP' : `CIRCUIT_${state}`,
                  details: {
                    state, failureRate: `${breaker.failureRate.toFixed(1)}%`, failureRateThreshold: `${MODEL.threshold.toFixed(1)}%`,
                    bufferedCalls: breaker.window.filter((v) => v >= 0).length, failedCalls: breaker.window.filter((v) => v === 1).length, notPermittedCalls: Math.round(breaker.notPermitted),
                  },
                },
              },
            },
          },
        },
      };
    },
  },
  {
    id: 'metrics', path: '/actuator/metrics/jvm', about: 'Heap, threads, pauses, p95 and p99',
    handle: () => ({
      status: 200, type: ACTUATOR,
      body: {
        source: `simulated service, ${APP_IDS[0]}`,
        'jvm.memory.used': { heapMb: Math.round(stats.heap), maxMb: MODEL.heapMb, edenMb: Math.round(stats.eden), survivorMb: Math.round(stats.survivor), oldMb: Math.round(stats.old) },
        'jvm.threads.live': { mode: config.threads, serving: Math.round(stats.threads), ...(config.threads === 'virtual' ? { carriers: MODEL.cores } : { max: MODEL.platformThreads }) },
        'jvm.gc.pause': { collector: config.gc, count: stats.gcCount, lastMs: r2(stats.pause) },
        'hikaricp.connections': { active: Math.round(stats.poolActive), max: MODEL.pool, pending: Math.round(stats.poolWaiting) },
        'http.server.requests': {
          perSecond: Math.round(stats.served), p50Ms: r1(stats.p50), p95Ms: r1(stats.p95), p99Ms: r1(stats.p99),
          failedPerSecond: Math.round(stats.errors), refusedPerSecond: Math.round(stats.shed),
          share: Object.fromEntries(APP_IDS.map((id, i) => [id, r2(weights[i])])),
        },
      },
    }),
  },
  {
    id: 'profile', path: '/api/v1/engineer/profile', about: 'Who I am and what I work with',
    handle: () => ({
      status: 200, type: API,
      body: {
        name: FULL_NAME, role: P.role, company: P.company, location: P.location, summary: P.summary, availability: P.availability.label,
        numbers: P.metrics.map((m) => ({ value: m.text ?? `${m.prefix ?? ''}${m.since ? yearsSince(m.since).toFixed(m.decimals ?? 0) : m.value}${m.suffix ?? ''}`, label: m.label })),
        stack: Object.fromEntries(P.stack.map((g) => [g.group, g.items])),
        education: P.education.map((e) => ({ school: e.school, detail: e.detail, ...(e.period ? { period: e.period } : {}) })),
        certificates: P.certificates.map((c) => ({ name: c.name, issuer: c.issuer, date: c.date })),
        languages: P.languages, email: P.email, linkedin: P.links[0].href, github: P.links[1].href,
        _links: { trajectory: '/api/v1/engineer/trajectory', projects: '/api/v1/engineer/projects' },
      },
    }),
  },
  {
    id: 'trajectory', path: '/api/v1/engineer/trajectory', about: 'Every role, newest first',
    handle: () => ({
      status: 200, type: API,
      body: {
        count: P.roles.length,
        roles: P.roles.map((r) => ({ title: r.title, company: r.company, period: r.period, location: r.location, summary: r.summary, wins: r.wins, ...(r.awards ? { awards: r.awards } : {}), skills: r.skills })),
      },
    }),
  },
  {
    id: 'projects', path: '/api/v1/engineer/projects', about: 'Projects, with what came of them',
    handle: () => ({
      status: 200, type: API,
      body: {
        count: P.projects.length,
        projects: P.projects.map((p, i) => ({ no: String(i + 1).padStart(2, '0'), name: p.name, year: p.year, scope: p.scope, summary: p.tagline, stack: p.badges, headline: `${p.headline.value} ${p.headline.label}`, outcomes: p.outcomes })),
      },
    }),
  },
];

const listeners = new Set<() => void>();
let reply: Reply | null = null;
let count = 0;
export const getReply = () => reply;
export const subscribeReply = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export function request(id: string) {
  warmUp();
  const endpoint = ENDPOINTS.find((e) => e.id === id) ?? ENDPOINTS[0];
  // Browsers round their clocks, so time a batch and divide.
  const RUNS = 40;
  const start = performance.now();
  let result = endpoint.handle();
  let body = JSON.stringify(result.body, null, 2);
  for (let i = 1; i < RUNS; i++) {
    result = endpoint.handle();
    body = JSON.stringify(result.body, null, 2);
  }
  const each = (performance.now() - start) / RUNS;
  const trace = hex(16);
  reply = {
    id: ++count, path: endpoint.path, status: result.status, reason: result.status === 200 ? 'OK' : 'Service Unavailable', body,
    headers: [
      ['Content-Type', result.type],
      ['Content-Length', String(new TextEncoder().encode(body).length)],
      ['X-B3-TraceId', trace],
      ['X-B3-SpanId', hex(16)],
      ['X-B3-Sampled', '1'],
      ['X-JVM-Compute', `${Math.max(each, 0.01).toFixed(2)}ms`],
    ],
  };
  log(result.status === 200 ? 'INFO' : 'WARN', 'RequestLog', `GET ${endpoint.path} ${result.status} | trace=${trace}`);
  listeners.forEach((fn) => fn());
}
