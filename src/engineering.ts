/**
 * The engineering notes: how each layer of a Java service is designed, and the design records and
 * schematics in the case studies. Facts live in profile.ts. This file is reasoning.
 *
 * `basis` keeps the two apart, on the page as well as here:
 *   record  the point is stated on LinkedIn
 *   note    design reasoning, not a description of any employer's system
 */
import type { NodeId } from './jvm/flow';

export type Basis = 'record' | 'note';
export const BASIS: Record<Basis, string> = { record: 'On my LinkedIn', note: 'Design note' };

// ---------------------------------------------------------------- the mesh

export interface LayerNote {
  name: string;
  short: string;
  /** The skills on the profile this layer uses, or where it comes from if it is not one. */
  source: string;
  lead: string;
  rows: [label: string, text: string][];
}

const layer = (name: string, short: string, source: string, lead: string, rows: [string, string, string, string, string]): LayerNote => ({
  name, short, source, lead,
  rows: (['Throughput', 'Thread safety', 'Idempotency', 'Schema', 'Fault tolerance'] as const).map((k, i) => [k, rows[i]]),
});

const spring = layer(
  'Spring Boot service', 'Java', 'On my profile: Java, Spring Boot, multithreading',
  'Java app 1, 2 and 3 are copies of the same service. Any of them can answer any request, so losing one costs capacity and nothing else.',
  [
    'Requests in flight equal the arrival rate times how long each one is held. Virtual threads make holding cheap, so the thread pool stops being the ceiling.',
    'Singleton beans keep no mutable state. Whatever is shared is either immutable or behind java.util.concurrent.',
    'The request ID goes into a table with a unique key, in the same transaction as the work. A repeat finds the first answer.',
    'Entities stay inside and DTOs are the contract, so tables can change without breaking callers.',
    'A timeout on every call out, a separate limit for each dependency, and a readiness probe that tells the truth.',
  ],
);

export const LAYERS: Record<NodeId, LayerNote> = {
  in: layer('Ingress', 'Clients', 'On my profile: system design', 'Where traffic arrives. You set how much of it in the chaos bay.', [
    'HTTP/2, so one connection carries many requests at once.',
    'Nothing is remembered between requests. Any connection can land on any gateway.',
    'A write carries an Idempotency-Key, and a retry sends the same key again.',
    'Paths are versioned and new fields are optional, so old clients keep working.',
    'Retries back off with some randomness, so a blip does not become a stampede.',
  ]),
  gw: layer('API gateway', 'Gateway', 'On my profile: system design. API work at HighRadius', 'One front door. It routes, checks the contract and decides which replica is fit to answer.', [
    'Event-loop I/O. It forwards bytes and never waits on a database itself.',
    'The routing table is immutable, and is replaced whole when it changes.',
    'It only retries what is safe to repeat: reads, and writes that carry a key.',
    'A malformed request is refused here, before it costs a worker thread.',
    'A circuit breaker for each replica. Enough failures and that replica gets no calls until a few trial ones succeed.',
  ]),
  sec: layer('Security and rate limiter', 'Limiter', 'Works with Spring Security. On my profile: system design', 'Who is asking, are they allowed, and have they asked too often.', [
    'Tokens are signed, so they are verified here without a call to the identity server.',
    'The token bucket is a single atomic update. Kept in Redis as a short script, every instance shares one limit.',
    'The request key is looked up first. A repeat gets the stored answer, not a second run.',
    'Scopes map to endpoints, and each refusal is logged with its trace ID.',
    'Past the limit it answers 429 with a Retry-After. Refusing early is cheaper than failing late.',
  ]),
  a: spring,
  b: spring,
  c: spring,
  redis: layer('Redis cache', 'Redis', 'On my profile: Redis. Fixed critical cache bugs at HighRadius', 'Answers the reads everyone keeps asking for, so the database does not have to.', [
    'Cache-aside for hot reads: one round trip under a millisecond in place of a query.',
    'Redis runs one command at a time, so a single command is atomic. Anything longer becomes a script.',
    'SET with NX and an expiry claims a request key exactly once.',
    'Keys carry a version. A new format gets a new prefix and the old entries age out.',
    'Expiry times are spread out and one caller reloads a missing key, so a popular one expiring does not flood the database.',
  ]),
  hikari: layer('HikariCP connection pool', 'HikariCP', 'Spring Boot’s default pool. On my profile: Hibernate, SQL', 'The narrowest point in most Java services, and the one people forget.', [
    'Small on purpose. A pool sized to what the database can run at once beats a big one that queues inside it.',
    'A connection belongs to one transaction at a time and is handed straight to the next.',
    'If a borrow times out, no SQL ran, so trying again is safe.',
    'Migrations use a connection of their own, so a long lock cannot drain the pool.',
    'A short wait, then a clear error. Virtual threads do not add connections, so this is where an unbounded service queues.',
  ]),
  kafka: layer('Kafka', 'Kafka', 'On my profile: Apache Kafka', 'What happened, in order, for anyone who needs to know. The caller does not wait for them.', [
    'Partitions are the unit of parallel work. Batching and compression do the rest.',
    'One consumer for each partition, so order within a key needs no locks.',
    'Delivery is at least once. Consumers remember event IDs and skip a repeat.',
    'Events are versioned and only ever gain fields.',
    'The event is written to an outbox table with the data, so a crash can neither lose it nor invent it.',
  ]),
  primary: layer('PostgreSQL primary', 'Primary DB', 'On my profile: PostgreSQL, SQL, query optimization', 'The one place that decides what is true.', [
    'It takes the writes. Indexes match the queries that run, not the ones that might.',
    'READ COMMITTED with a version column to catch lost updates. SERIALIZABLE where a rule spans several rows.',
    'Unique constraints are the last line. The second insert fails, whatever the code did.',
    'Money is NUMERIC, never floating point. Migrations add first and remove later.',
    'A commit waits for one standby, and restoring from backup is something you practise.',
  ]),
  replica: layer('PostgreSQL replica', 'Replica DB', 'On my profile: PostgreSQL, SQL', 'Takes the reads that can be a moment old.', [
    'Reports and lists go here, which leaves the primary free to write.',
    'Read-only transactions on one steady snapshot.',
    'A read can be repeated as often as you like.',
    'It follows the primary exactly, so a migration has to suit both.',
    'It watches how far behind it is. Too far, and reads go back to the primary. It can also take over.',
  ]),
  consumers: layer('Consumer group', 'Consumers', 'On my profile: Apache Kafka, Java', 'Java workers that react to events in their own time.', [
    'Grows to one consumer for each partition. After that, extra ones sit idle.',
    'Each owns its partitions outright, so nothing is shared.',
    'Handle the event, then commit the offset. A crash in between repeats it, and the event ID makes that harmless.',
    'It understands the old and new version of an event for as long as both are in the log.',
    'When one stops, its partitions move to the others. Lag is the alarm worth having.',
  ]),
};

// ---------------------------------------------------------------- schematics

export type PartKind = 'client' | 'service' | 'store' | 'cache' | 'data' | 'job';
export interface Part {
  id: string;
  label: string;
  kind: PartKind;
  basis: Basis;
  /** Centre on a 100 × 60 board. */
  x: number;
  y: number;
  detail: string;
}
export interface Zone { label: string; x: number; y: number; w: number; h: number }

export interface DesignRecord {
  area: 'Concurrency' | 'Consistency' | 'Caching and queries' | 'Resilience';
  decision: string;
  context: string;
  cost: string;
  basis: Basis;
}

export interface Rfc {
  zones: Zone[];
  parts: Part[];
  wires: [string, string][];
  records: DesignRecord[];
}

/** By project id. Projects without one keep the simpler drawing from profile.ts. */
export const RFCS: Record<string, Rfc> = {
  'registry-integration': {
    zones: [{ label: 'Java and Spring Boot', x: 24.5, y: 2.5, w: 50.5, h: 55 }],
    parts: [
      { id: 'reg', label: 'Registries', kind: 'client', basis: 'record', x: 10.5, y: 30, detail: 'International statutory corporate registries: the official source for who a company is, who runs it and who owns it.' },
      { id: 'check', label: 'Contract check', kind: 'job', basis: 'record', x: 37, y: 12.5, detail: 'Strict contract validation. Data from outside is checked before anything else reads it.' },
      { id: 'int', label: 'Integration', kind: 'service', basis: 'record', x: 37, y: 30, detail: 'The end-to-end backend integration. It retrieves and ingests automatically what used to be collected by hand.' },
      { id: 'keys', label: 'Request keys', kind: 'data', basis: 'note', x: 37, y: 48.5, detail: 'Where a design like this remembers what it has already done, so a retry finds the first answer and does not start again.' },
      { id: 'ent', label: 'Entity data', kind: 'store', basis: 'record', x: 62.5, y: 18, detail: 'Legal entity profiles, director and officer structures, and beneficial ownership (UBO) hierarchies.' },
      { id: 'docs', label: 'Filings', kind: 'store', basis: 'record', x: 62.5, y: 42, detail: 'Constitutional filing documents, taken in through a structured pipeline.' },
      { id: 'onb', label: 'Onboarding', kind: 'service', basis: 'record', x: 88.5, y: 18, detail: 'The digital onboarding workflows for corporate and institutional clients.' },
      { id: 'tre', label: 'Client setup', kind: 'job', basis: 'record', x: 88.5, y: 42, detail: 'Downstream treasury and product-provisioning platforms: treasury channels, wire transfers and transaction banking services.' },
    ],
    wires: [['reg', 'int'], ['check', 'int'], ['keys', 'int'], ['int', 'ent'], ['int', 'docs'], ['ent', 'onb'], ['docs', 'onb'], ['onb', 'tre']],
    records: [
      { area: 'Consistency', decision: 'Make every step safe to repeat.', context: 'Client setup crosses several platforms, and any call can time out after it has already worked.', cost: 'Each step needs a key and a stored answer, and someone has to decide how long to keep them.', basis: 'record' },
      { area: 'Resilience', decision: 'Check the contract at the door, and be strict about it.', context: 'The data comes from outside, and every jurisdiction has its own idea of a company record.', cost: 'A harmless change upstream can be refused, so refusals have to be visible and quick to act on.', basis: 'record' },
      { area: 'Concurrency', decision: 'Fetch in parallel, with a cap for each source.', context: 'Profiles, officers and filings are separate calls. One after another, the waits add up.', cost: 'Every source has its own limits, so each cap is configuration to look after.', basis: 'note' },
      { area: 'Caching and queries', decision: 'Keep the original document beside the parsed record.', context: 'When someone asks where a detail came from, you can show them.', cost: 'More to store, and a retention rule to follow.', basis: 'note' },
    ],
  },
  'rules-engine': {
    zones: [{ label: 'Storage', x: 22, y: 3, w: 24, h: 53 }, { label: 'JVM', x: 47.5, y: 3, w: 47.5, h: 53 }],
    parts: [
      { id: 'app', label: 'Web app', kind: 'client', basis: 'record', x: 9.5, y: 30, detail: 'The product people use. Its efficiency and performance were the point of the work.' },
      { id: 'db', label: 'SQL database', kind: 'store', basis: 'record', x: 34, y: 15, detail: 'Answers simpler, streamlined queries, because it no longer has to make the decisions as well.' },
      { id: 'cache', label: 'Redis cache', kind: 'cache', basis: 'record', x: 34, y: 47, detail: 'Critical bugs in the cache implementation were found and eliminated in the same stretch of work. The award names both.' },
      { id: 'facts', label: 'Data in memory', kind: 'data', basis: 'record', x: 59, y: 15, detail: 'What the queries return is held and processed inside the application.' },
      { id: 'set', label: 'Rule set', kind: 'data', basis: 'note', x: 59, y: 47, detail: 'In a design like this the rules are compiled once into an immutable set that every thread can read without a lock.' },
      { id: 'engine', label: 'Rules engine', kind: 'service', basis: 'record', x: 83.5, y: 15, detail: 'Runs the data through a set of rules. Inspired by Drools, and engineered from the ground up for this product.' },
      { id: 'out', label: 'Decision', kind: 'job', basis: 'record', x: 83.5, y: 47, detail: 'The result goes straight back to the application.' },
    ],
    wires: [['app', 'db'], ['app', 'cache'], ['db', 'facts'], ['facts', 'engine'], ['set', 'engine'], ['engine', 'out']],
    records: [
      { area: 'Caching and queries', decision: 'Take the decision out of SQL. The query fetches, the engine decides.', context: 'The queries were carrying logic the application could run for itself.', cost: 'More rows cross the network, so fetch only the columns the rules read.', basis: 'record' },
      { area: 'Concurrency', decision: 'Compile the rules into one immutable set and share it across threads.', context: 'Rules are read on every request and change rarely, so a lock on each read would be waste.', cost: 'A change builds a whole new set and swaps one reference. Requests already running finish on the old rules.', basis: 'note' },
      { area: 'Consistency', decision: 'Read the facts in one short, read-only transaction, then evaluate outside it.', context: 'Rules need a consistent view of an invoice, not a lock on it.', cost: 'The answer is true as of that snapshot. Acting on it means checking the row version again.', basis: 'note' },
      { area: 'Resilience', decision: 'Let a broken rule fail on its own.', context: 'One bad condition should not stop every other decision.', cost: 'The result has to say which rules did not run, and someone has to look.', basis: 'note' },
    ],
  },
  'spring-boot': {
    zones: [{ label: 'JVM start-up', x: 25, y: 3, w: 52, h: 53 }],
    parts: [
      { id: 'old', label: 'Spring agents', kind: 'service', basis: 'record', x: 11, y: 15, detail: 'The starting point: Java agents built on the Spring Framework.' },
      { id: 'plan', label: 'Migration', kind: 'job', basis: 'record', x: 11, y: 47, detail: 'The migration strategies, which Angad both led and implemented.' },
      { id: 'main', label: 'Spring Boot', kind: 'service', basis: 'record', x: 38, y: 30, detail: 'The same agents, now started and configured by Spring Boot.' },
      { id: 'ctx', label: 'Context', kind: 'data', basis: 'note', x: 64, y: 15, detail: 'Building the application context is where start-up time usually goes: scanning, wiring, and creating beans before anyone needs them.' },
      { id: 'pool', label: 'Connections', kind: 'store', basis: 'note', x: 64, y: 47, detail: 'Opening every connection before the first task is another common wait. A small minimum lets the pool fill as work arrives.' },
      { id: 'ready', label: 'Ready to work', kind: 'job', basis: 'record', x: 89, y: 30, detail: 'Start-up time came down by 95 percent.' },
    ],
    wires: [['old', 'main'], ['plan', 'main'], ['main', 'ctx'], ['main', 'pool'], ['ctx', 'ready'], ['pool', 'ready']],
    records: [
      { area: 'Resilience', decision: 'Move the Java-based Spring agents to Spring Boot.', context: 'Nearly all of the time they took to start turned out to be avoidable. An agent that starts quickly also recovers quickly.', cost: 'Every agent has to be migrated and proven, and the strategy for that is half the work.', basis: 'record' },
      { area: 'Concurrency', decision: 'Let the framework own the executors.', context: 'Pool sizes, names and shutdown order then live in configuration, where people can see them.', cost: 'Defaults have to be checked against the real load before they are trusted.', basis: 'note' },
      { area: 'Consistency', decision: 'Give each unit of work one owner while two versions run side by side.', context: 'During a migration the old and new agents can reach for the same task.', cost: 'A status row that both versions respect, claimed with SELECT … FOR UPDATE SKIP LOCKED.', basis: 'note' },
      { area: 'Caching and queries', decision: 'Load at start-up only what the first task needs.', context: 'Warming every cache up front trades a slow start for a benefit most runs never see.', cost: 'The first caller of a lazy part pays for it.', basis: 'note' },
    ],
  },
  'api-offload': {
    zones: [{ label: 'JVM', x: 48.5, y: 34, w: 48.5, h: 23 }],
    parts: [
      { id: 'user', label: 'Application', kind: 'client', basis: 'record', x: 10.5, y: 30, detail: 'Where the difference is felt: 70 percent better responsiveness.' },
      { id: 'net', label: 'Network calls', kind: 'job', basis: 'record', x: 35, y: 30, detail: 'Optimized as part of the change.' },
      { id: 'ui', label: 'UI VMs', kind: 'service', basis: 'record', x: 61, y: 13, detail: 'The machines that were under strain. They now carry less of the work.' },
      { id: 'api', label: 'API layer', kind: 'service', basis: 'record', x: 61, y: 47, detail: 'The API-based solution that took on the redistributed work.' },
      { id: 'exec', label: 'Executor', kind: 'data', basis: 'note', x: 85, y: 47, detail: 'Work behind an API like this usually runs on a bounded executor, so a burst queues in one known place.' },
      { id: 'work', label: 'Workloads', kind: 'job', basis: 'record', x: 85, y: 13, detail: 'Redistributed, so they no longer all land on the UI machines.' },
    ],
    wires: [['user', 'net'], ['net', 'ui'], ['net', 'api'], ['ui', 'work'], ['api', 'exec'], ['exec', 'work']],
    records: [
      { area: 'Resilience', decision: 'Move work off the UI machines and behind an API.', context: 'They were under strain, and they were the part people were waiting on.', cost: 'One more service to run, and a network hop that has to earn its place.', basis: 'record' },
      { area: 'Concurrency', decision: 'Make independent calls in parallel and join them once.', context: 'The page then waits for the slowest call, not for the sum of all of them.', cost: 'Parallel calls need a cap, or one page can use up the pool behind it.', basis: 'note' },
      { area: 'Consistency', decision: 'Let a write return the new state.', context: 'Reading it back at once can hit a replica that has not caught up.', cost: 'The response is larger, and it becomes part of the contract.', basis: 'note' },
      { area: 'Caching and queries', decision: 'Send only what changed, with an ETag on what did not.', context: 'The cheapest network call is the one with an empty answer.', cost: 'The server has to know, cheaply, that nothing changed.', basis: 'note' },
    ],
  },
  'invoice-agents': {
    zones: [{ label: 'JVM', x: 25, y: 3, w: 50, h: 53 }],
    parts: [
      { id: 'inv', label: 'Invoices', kind: 'data', basis: 'record', x: 10.5, y: 15, detail: 'Client invoices, in the millions.' },
      { id: 'cust', label: 'Customer data', kind: 'data', basis: 'record', x: 10.5, y: 45, detail: 'Processed alongside the invoices.' },
      { id: 'req', label: 'Requirements', kind: 'job', basis: 'record', x: 37.5, y: 12, detail: 'The business requirements that decide how the data is processed.' },
      { id: 'agent', label: 'Java agents', kind: 'service', basis: 'record', x: 37.5, y: 30, detail: 'Several of them, built to be generic rather than tied to a single case.' },
      { id: 'orm', label: 'Hibernate', kind: 'service', basis: 'record', x: 62.5, y: 30, detail: 'Listed for this role. In a design like this, writes go in batches and the session is cleared between them.' },
      { id: 'aside', label: 'Set aside', kind: 'job', basis: 'note', x: 62.5, y: 49, detail: 'Where a design like this puts an invoice it cannot read, so the rest of the batch carries on.' },
      { id: 'db', label: 'SQL database', kind: 'store', basis: 'note', x: 88, y: 30, detail: 'In a design like this, where the processed data lands. SQL is one of the skills listed for this role.' },
      { id: 'o2c', label: 'Collections', kind: 'client', basis: 'record', x: 88, y: 12, detail: 'The order-to-cash product. Many of the features Angad owned or improved here are used by more than 500 clients.' },
    ],
    wires: [['inv', 'agent'], ['cust', 'agent'], ['req', 'agent'], ['agent', 'orm'], ['agent', 'aside'], ['orm', 'db'], ['db', 'o2c']],
    records: [
      { area: 'Concurrency', decision: 'Build generic agents, not one program for each case.', context: 'The same kind of agent can then be pointed at different business requirements.', cost: 'The differences move into configuration, which needs the same care as code.', basis: 'record' },
      { area: 'Consistency', decision: 'Commit in small batches, each with its own checkpoint.', context: 'One transaction over millions of rows holds its locks too long and cannot resume.', cost: 'A rerun starts part-way, so every row has to be safe to process twice.', basis: 'note' },
      { area: 'Caching and queries', decision: 'Page by the last key seen, not by offset.', context: 'With an offset, each page re-reads everything before it. Page ten thousand is slower than page one.', cost: 'You can only move forward, and the order needs an index.', basis: 'note' },
      { area: 'Resilience', decision: 'Set a bad invoice aside and carry on.', context: 'One unreadable record should not hold up a million good ones.', cost: 'Someone has to own the list of what was set aside.', basis: 'note' },
    ],
  },
};

// ---------------------------------------------------------------- roles

/** Which parts of the mesh a skill on the profile lights up. */
const SKILL_PARTS: [RegExp, NodeId[]][] = [
  [/^(Java|Spring|Multithreading|Performance tuning)/, ['a', 'b', 'c']],
  [/Kafka/, ['kafka', 'consumers']],
  [/SQL|Query optimization/, ['primary', 'replica']],
  [/Hibernate/, ['hikari']],
  [/Redis/, ['redis']],
  [/System design|High-level design|API|Microservices/, ['in', 'gw']],
];
export const partsFor = (words: string[]) => new Set(words.flatMap((w) => SKILL_PARTS.filter(([re]) => re.test(w)).flatMap(([, ids]) => ids)));

/** The case studies that belong to each role. */
export const ROLE_PROJECTS: Record<string, string[]> = {
  jpmc: ['registry-integration'],
  sde2: ['rules-engine', 'api-offload'],
  ase2: ['spring-boot'],
  ase1: ['invoice-agents'],
};
