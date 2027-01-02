/**
 * PROFILE_DATA: every word and number about Angad, in one place. The page, the résumé view and the
 * console endpoints all read it. Dates and awards follow linkedin.com/in/angadsharma99.
 */

export type VisualId = 'registry' | 'refraction' | 'rules' | 'startup' | 'offload' | 'agents' | 'quake' | 'rooms';

export interface Metric {
  label: string;
  /** A word in place of a number, where the fact is not a number. */
  text?: string;
  /** A fixed number, or `since` for a figure that counts years from a date. */
  value?: number;
  since?: string;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

export interface Role {
  id: string;
  title: string;
  company: string;
  period: string;
  location: string;
  summary: string;
  wins: string[];
  awards?: string[];
  skills: string[];
}

export interface ArchNode {
  id: string;
  label: string;
  detail: string;
  /** Position on a 100 × 60 board. */
  x: number;
  y: number;
}

export interface CaseStudy {
  id: string;
  name: string;
  tagline: string;
  year: string;
  scope: string;
  /** Flagship work gets a full pinned card. The rest sit side by side below. */
  flagship: boolean;
  visual: VisualId;
  badges: string[];
  headline: { value: string; label: string };
  challenge: string[];
  architecture: { nodes: ArchNode[]; edges: [string, string][]; note: string };
  decisions: { chose: string; over: string; because: string }[];
  impact: { label: string; before: number; after: number; unit: string }[];
  impactNote?: string;
  outcomes: string[];
  /** Said under the schematic, where an employer’s confidentiality matters more than usual. */
  caution?: string;
}

export interface Capability {
  id: 'heap' | 'threads' | 'persistence' | 'events' | 'rules' | 'trace' | 'stack';
  title: string;
  body: string;
}

export interface Profile {
  firstName: string;
  lastName: string;
  role: string;
  company: string;
  location: string;
  timezone: string;
  timezoneLabel: string;
  coordinates: string;
  availability: { label: string; detail: string };
  /** `accent` is set in the serif italic. */
  positioning: { before: string; accent: string; after: string };
  summary: string;
  /** The opening lines of the page. The résumé keeps `summary`. */
  lead: string;
  /** The current job, as the page tells it. Public wording only: the same facts as the role below. */
  now: { since: string; lede: string; project: string; work: { name: string; body: string }[] };
  metrics: Metric[];
  capabilities: Capability[];
  stack: { group: string; items: string[] }[];
  projects: CaseStudy[];
  roles: Role[];
  education: { school: string; detail: string; period?: string }[];
  certificates: { name: string; issuer: string; date: string; href: string }[];
  languages: string[];
  recommendations: { quote: string; name: string; title: string; relation: string }[];
  contact: { before: string; accent: string; after: string; body: string };
  email: string;
  links: { id: 'linkedin' | 'github' | 'youtube' | 'x'; label: string; href: string }[];
  site: string;
}

const simplified = 'Select a part to see what it does. Simplified from the public summary.';

export const PROFILE_DATA: Profile = {
  firstName: 'Angad',
  lastName: 'Sharma',
  role: 'Software Engineer II',
  company: 'JPMorganChase',
  location: 'Bengaluru, India',
  timezone: 'Asia/Kolkata',
  timezoneLabel: 'IST',
  coordinates: '12.9716° N, 77.5946° E',
  availability: {
    label: 'Open to a good conversation',
    detail: 'Working at JPMorganChase. Happy to talk backends, performance and finance software.',
  },
  positioning: { before: 'Backend engineer for', accent: 'financial systems', after: '.' },
  summary:
    'Java, Spring Boot, and distributed backend systems. Four years on order-to-cash software at HighRadius, and now international client onboarding at JPMorganChase.',

  lead: 'I build the Java backends that bring corporate and institutional clients on board, across international jurisdictions. Before that, four years on order-to-cash software at HighRadius.',
  now: {
    since: 'Since September 2025, in Bengaluru',
    lede: 'Java backend systems for global corporate and institutional client onboarding, across international jurisdictions.',
    project: 'registry-integration',
    work: [
      { name: 'Corporate registry integration', body: 'Architected and delivered single-handedly, end to end. Legal profiles, directors, ownership and filings now arrive automatically, where documents used to be collected by hand.' },
      { name: 'From onboarding to treasury', body: 'Service-to-service integrations that carry a new client from digital onboarding into treasury channels, wire transfers and transaction banking services.' },
      { name: 'Fault-tolerant services', body: 'Java and Spring Boot microservices for multi-market onboarding, with strict contract validation, idempotent APIs, automated testing and security controls.' },
    ],
  },

  // Each one says where it is from, because the hero puts them next to the current employer.
  metrics: [
    { label: 'build of an end-to-end registry integration at JPMorganChase', text: 'SOLO' },
    { label: 'less start-up time for agents at HighRadius', value: 95, suffix: '%' },
    { label: 'HighRadius clients use features I worked on', value: 500, suffix: '+' },
    { label: 'years in finance software', since: '2021-08-02', decimals: 1 },
  ],

  capabilities: [
    {
      id: 'heap',
      title: 'Garbage collection nobody notices',
      body: 'New objects fill Eden, a collection sweeps it, and what is still in use moves along. The job is keeping the pause short and p99 flat.',
    },
    {
      id: 'threads',
      title: 'Threads that don’t wait around',
      body: 'Most of a request is spent waiting. In a pool that holds a thread. A virtual thread lets go.',
    },
    {
      id: 'persistence',
      title: 'The query you never run',
      body: 'One read, two routes, the same clock. Then the pool of connections everything shares.',
    },
    {
      id: 'events',
      title: 'Events in order, contracts kept',
      body: 'Six partitions, three consumers. Stop one and its share moves to the others.',
    },
    {
      id: 'rules',
      title: 'Rules that run in the application',
      body: 'I built a rules engine at HighRadius. Watch one decide, condition by condition.',
    },
    {
      id: 'trace',
      title: 'Finding the slow part',
      body: 'Move the loupe along this request. One of these bars is not what it looks like.',
    },
    {
      id: 'stack',
      title: 'The stack, in orbit',
      body: 'Drag to turn it. Pick a skill to see what it belongs to.',
    },
  ],
  stack: [
    { group: 'Backend', items: ['Java', 'Spring Boot', 'Hibernate / JPA', 'REST APIs', 'Microservices', 'Kafka', 'JUnit'] },
    { group: 'Data and cloud', items: ['PostgreSQL', 'MySQL', 'SQL', 'Redis', 'AWS (EC2, S3)', 'Azure', 'GCP', 'Jenkins', 'CI/CD'] },
    {
      group: 'Design and performance',
      items: ['Distributed systems', 'System design', 'High-level design', 'Low-level design', 'Multithreading', 'Performance tuning', 'Query optimization'],
    },
    { group: 'Where it started', items: ['Android', 'Kotlin', 'Maps API', 'C++', 'Unreal Engine 4', 'Algorithms'] },
  ],

  projects: [
    // Kept general on purpose: public wording only.
    {
      id: 'registry-integration',
      name: 'Corporate registry integration',
      tagline: 'An end-to-end backend integration with international statutory corporate registries, for onboarding corporate and institutional clients.',
      year: 'Since 2025',
      scope: 'JPMorganChase',
      flagship: true,
      visual: 'registry',
      badges: ['Java', 'Spring Boot', 'RESTful APIs', 'Idempotent orchestration'],
      headline: { value: 'End to end', label: 'architected and delivered single-handedly' },
      challenge: [
        'Before a bank can serve a company it has to know who that company is: its legal profile, its directors and officers, and who ultimately owns it. That proof sits with statutory corporate registries in many jurisdictions.',
        'Collecting it by hand was the bottleneck. The integration retrieves and ingests it automatically, then client setup carries on through treasury and product-provisioning platforms.',
      ],
      architecture: {
        note: simplified,
        nodes: [
          { id: 'reg', label: 'Registries', x: 11, y: 30, detail: 'International statutory corporate registries.' },
          { id: 'int', label: 'Integration', x: 37, y: 30, detail: 'Retrieves and ingests profiles, structures and filings automatically.' },
          { id: 'onb', label: 'Onboarding', x: 63, y: 30, detail: 'The digital onboarding workflows that rely on it.' },
          { id: 'tre', label: 'Client setup', x: 89, y: 30, detail: 'Treasury channels, wire transfers and transaction banking services.' },
        ],
        edges: [['reg', 'int'], ['int', 'onb'], ['onb', 'tre']],
      },
      decisions: [
        { chose: 'Automated retrieval and ingestion', over: 'collecting documents by hand', because: 'It streamlined cross-border entity verification and removed the manual bottleneck.' },
        { chose: 'Idempotent orchestration', over: 'trusting that every call happens exactly once', because: 'Setting up one client touches treasury channels, wire transfers and transaction banking services. Repeating a step must never set anything up twice.' },
      ],
      impact: [],
      outcomes: [
        'Manual document collection bottlenecks eliminated',
        'Cross-border entity verification streamlined',
        'Client setup orchestrated across treasury channels, wire transfers and transaction banking services',
      ],
      caution: 'The layout is mine. It names no internal systems and no registries, and gives no internal figures.',
    },
    {
      id: 'rules-engine',
      name: 'Rules engine',
      tagline: 'A specialized engine, inspired by Drools, that moved decisions out of database queries and into the application.',
      year: '2025',
      scope: 'HighRadius',
      flagship: true,
      visual: 'rules',
      badges: ['Java', 'Low-level design', 'Query optimization', 'Redis'],
      headline: { value: 'Spot Award', label: 'July 2025, for building it from the ground up' },
      challenge: [
        'Database queries were carrying work the application could do for itself. The aim was to streamline them by processing the data in the application.',
        'Drools showed the shape of an answer: keep the rules apart from the code, then run the data through them. This engine was written from scratch for one product.',
      ],
      architecture: {
        note: simplified,
        nodes: [
          { id: 'app', label: 'Web app', x: 10, y: 30, detail: 'The product people use. Its efficiency and performance were the point of the work.' },
          { id: 'db', label: 'Database', x: 34, y: 13, detail: 'Answers simpler, streamlined queries, because it no longer has to make the decisions as well.' },
          { id: 'cache', label: 'Redis cache', x: 34, y: 47, detail: 'A separate fix in the same stretch of work: critical bugs in the cache implementation, found and eliminated. The award names both.' },
          { id: 'data', label: 'Data in memory', x: 58, y: 13, detail: 'What the queries return is held and processed inside the application.' },
          { id: 'engine', label: 'Rules engine', x: 82, y: 13, detail: 'Runs the data through a set of rules. Inspired by Drools, and specialized for this product.' },
          { id: 'out', label: 'Decision', x: 82, y: 47, detail: 'The result goes straight back to the application.' },
        ],
        edges: [['app', 'db'], ['app', 'cache'], ['db', 'data'], ['data', 'engine'], ['engine', 'out']],
      },
      decisions: [
        { chose: 'Processing data in the application', over: 'asking more of the database', because: 'It streamlined the queries and made the web application faster and more efficient.' },
        { chose: 'A specialized engine', over: 'Drools as it comes', because: 'Drools was the inspiration. This one was engineered from the ground up for the job.' },
      ],
      impact: [],
      outcomes: [
        'Better efficiency and performance in the web application',
        'A Spot Award in July 2025 for the engine and the Redis cache fixes',
      ],
    },
    {
      id: 'spring-boot',
      name: 'Spring Boot migration',
      tagline: 'Led the move of Java-based Spring agents to Spring Boot, and took almost all of the waiting out of starting them.',
      year: '2024',
      scope: 'HighRadius',
      flagship: true,
      visual: 'startup',
      badges: ['Spring Boot', 'Spring Framework', 'Java', 'Migration lead'],
      headline: { value: '95%', label: 'less start-up time' },
      challenge: [
        'The product relied on Java-based Spring agents, and nearly all of the time they took to start turned out to be avoidable.',
        'The task had two halves: work out how to migrate them, then do it.',
      ],
      architecture: {
        note: simplified,
        nodes: [
          { id: 'old', label: 'Spring agents', x: 11, y: 30, detail: 'The starting point: Java agents built on the Spring Framework.' },
          { id: 'plan', label: 'Strategy', x: 37, y: 30, detail: 'The migration strategies, which Angad both led and implemented.' },
          { id: 'new', label: 'Spring Boot', x: 63, y: 30, detail: 'The same agents, now running on Spring Boot.' },
          { id: 'ready', label: 'Ready to work', x: 89, y: 30, detail: 'Start-up time came down by 95 percent.' },
        ],
        edges: [['old', 'plan'], ['plan', 'new'], ['new', 'ready']],
      },
      decisions: [
        { chose: 'Moving to Spring Boot', over: 'keeping the Java-based Spring agents', because: 'What took a hundred seconds before would take five after.' },
      ],
      impact: [{ label: 'Agent start-up time', before: 100, after: 5, unit: '' }],
      impactNote: 'Shown as an index, with the time before the migration set to 100.',
      outcomes: ['His manager credits the migrations he led with boosting efficiency'],
    },
    {
      id: 'api-offload',
      name: 'API offload',
      tagline: 'Took the strain off the UI machines by moving work behind an API, and the whole application answered faster.',
      year: '2025',
      scope: 'HighRadius',
      flagship: true,
      visual: 'offload',
      badges: ['API design', 'System design', 'Performance tuning', 'Multithreading'],
      headline: { value: '70%', label: 'gain in application responsiveness' },
      challenge: [
        'The virtual machines serving the UI were under strain, and the application was less responsive for it.',
        'The answer needed three things at once: better network calls, work spread differently, and less load on those machines.',
      ],
      architecture: {
        note: simplified,
        nodes: [
          { id: 'user', label: 'Application', x: 11, y: 30, detail: 'Where the difference is felt: 70 percent better responsiveness.' },
          { id: 'net', label: 'Network calls', x: 37, y: 30, detail: 'Optimized as part of the change.' },
          { id: 'ui', label: 'UI VMs', x: 64, y: 13, detail: 'The machines that were under strain. They now carry less of the work.' },
          { id: 'api', label: 'API layer', x: 64, y: 47, detail: 'The API-based solution that took on the redistributed work.' },
          { id: 'work', label: 'Workloads', x: 89, y: 30, detail: 'Redistributed, so they no longer all land on the UI machines.' },
        ],
        edges: [['user', 'net'], ['net', 'ui'], ['net', 'api'], ['api', 'work'], ['ui', 'work']],
      },
      decisions: [
        { chose: 'An API-based solution', over: 'leaving the load on the UI machines', because: 'It spread the work out and took the strain off the part people were waiting on.' },
      ],
      impact: [{ label: 'Application responsiveness', before: 100, after: 170, unit: '' }],
      impactNote: 'Shown as an index, with responsiveness before the change set to 100.',
      outcomes: ['Optimized network calls', 'Workloads redistributed, with less strain on the UI VMs'],
    },
    {
      id: 'invoice-agents',
      name: 'Invoice agents',
      tagline: 'Generic Java agents that work through millions of client invoices for the Collections product.',
      year: '2023',
      scope: 'HighRadius',
      flagship: true,
      visual: 'agents',
      badges: ['Java', 'Hibernate', 'SQL', 'Order to cash'],
      headline: { value: 'Millions', label: 'of client invoices processed' },
      challenge: [
        'Collections is the part of order to cash where a company gets paid. It runs on client invoices and customer data, in very large amounts.',
        'The agents had to get through that volume efficiently, and follow each set of business requirements as they went.',
      ],
      architecture: {
        note: simplified,
        nodes: [
          { id: 'inv', label: 'Invoices', x: 11, y: 13, detail: 'Client invoices, in the millions.' },
          { id: 'cust', label: 'Customer data', x: 11, y: 47, detail: 'Processed alongside the invoices.' },
          { id: 'agent', label: 'Java agents', x: 41, y: 30, detail: 'Several of them, built to be generic rather than tied to a single case.' },
          { id: 'req', label: 'Requirements', x: 68, y: 13, detail: 'The business requirements that decide how the data is processed.' },
          { id: 'o2c', label: 'Collections', x: 89, y: 30, detail: 'The order-to-cash product. Many of the features Angad owned or improved here are used by more than 500 clients.' },
        ],
        edges: [['inv', 'agent'], ['cust', 'agent'], ['req', 'agent'], ['agent', 'o2c']],
      },
      decisions: [
        { chose: 'Generic agents', over: 'one-off programs', because: 'The same kind of agent could process data to suit different business requirements.' },
      ],
      impact: [],
      outcomes: [
        'Millions of client invoices and customer records processed',
        'Product features he owned and improved, many now used by more than 500 clients',
      ],
    },
    {
      id: 'earthquake-watcher',
      name: 'Earthquake Watcher App',
      tagline: 'An Android app that maps earthquakes as they happen and warns you about the near ones.',
      year: '2020',
      scope: 'Personal project',
      flagship: false,
      visual: 'quake',
      badges: ['Android', 'Kotlin', 'Maps API'],
      headline: { value: 'Live', label: 'seismic data on a map' },
      challenge: [
        'Seismic data is public, but it arrives as raw records. The app turns it into a map you can read, and an alert when something happens near you.',
        'It had to do that in the background without draining the battery.',
      ],
      architecture: {
        note: 'Select a part to see what it does.',
        nodes: [
          { id: 'feed', label: 'Seismic data', x: 11, y: 30, detail: 'Pulled from authoritative sources, then parsed for display.' },
          { id: 'async', label: 'AsyncTask', x: 37, y: 30, detail: 'Runs the network and parsing work off the main thread, tuned for battery and memory.' },
          { id: 'map', label: 'Maps API', x: 64, y: 13, detail: 'Shows each event in place, with real-time geolocation.' },
          { id: 'svc', label: 'Service', x: 64, y: 47, detail: 'An Android background service that watches for nearby events.' },
          { id: 'ui', label: 'Material UI', x: 89, y: 13, detail: 'XML layouts and custom views, following Material Design.' },
          { id: 'push', label: 'Alerts', x: 89, y: 47, detail: 'Real-time notifications when an event is close to you.' },
        ],
        edges: [['feed', 'async'], ['async', 'map'], ['async', 'svc'], ['map', 'ui'], ['svc', 'push']],
      },
      decisions: [
        { chose: 'A background service', over: 'checking only while the app is open', because: 'An earthquake alert is no use if you have to go looking for it.' },
      ],
      impact: [],
      outcomes: ['Unit tests in JUnit and instrumented tests in Espresso', 'Battery and memory use optimized'],
    },
    {
      id: 'escape-room',
      name: 'Escape Room Game',
      tagline: 'A game in Unreal Engine 4 and C++, with physical puzzles, AI characters and levels that stream in as you go.',
      year: '2019',
      scope: 'Personal project',
      flagship: false,
      visual: 'rooms',
      badges: ['C++', 'Unreal Engine 4', 'Blueprints'],
      headline: { value: 'UE4', label: 'and C++, with PhysX physics' },
      challenge: [
        'An escape room only works if every puzzle, object and door behaves the way a player expects.',
        'That meant solid game logic underneath, believable physics on top, and levels that load without breaking the spell.',
      ],
      architecture: {
        note: 'Select a part to see what it does.',
        nodes: [
          { id: 'logic', label: 'Game logic', x: 11, y: 30, detail: 'Written in C++ and Blueprints: the puzzles and the rules that connect them.' },
          { id: 'phys', label: 'PhysX', x: 38, y: 13, detail: 'Realistic physics and objects you can pick up and use.' },
          { id: 'npc', label: 'NPCs', x: 38, y: 47, detail: 'AI elements for the characters who are not you.' },
          { id: 'level', label: 'Level streaming', x: 65, y: 30, detail: 'Loads and unloads parts of the level, with careful memory management.' },
          { id: 'play', label: 'Player', x: 90, y: 30, detail: 'Tuned to run reliably on different hardware.' },
        ],
        edges: [['logic', 'phys'], ['logic', 'npc'], ['phys', 'level'], ['npc', 'level'], ['level', 'play']],
      },
      decisions: [
        { chose: 'Streaming the level', over: 'loading everything up front', because: 'It keeps memory under control on a range of hardware.' },
      ],
      impact: [],
      outcomes: ['Unit tested and debugged with Unreal’s own tools and Visual Studio', 'Optimized across hardware configurations'],
    },
    {
      id: 'cut-glass',
      name: 'Cut Glass',
      tagline: 'The renderer behind this site. Each pane is a lens, and it bends what is really behind it.',
      year: '2026',
      scope: 'This website',
      flagship: false,
      visual: 'refraction',
      badges: ['WebGL 2', 'React 19', 'TypeScript'],
      headline: { value: '0', label: 'React renders while the pointer moves' },
      challenge: [
        'Glass on the web is usually a blurred rectangle. Real glass bends light at its edges, splits it into colour and catches a highlight, and all three change as you move.',
        'The page had to do that for every card at once, stay in step with scrolling, and keep the text on top as ordinary selectable HTML.',
      ],
      architecture: {
        note: 'Select a part to see what it does.',
        nodes: [
          { id: 'dom', label: 'HTML layout', x: 11, y: 14, detail: 'Cards and words are normal elements. Each registers its box with the stage, so layout, text selection and screen readers work as usual.' },
          { id: 'ticker', label: 'One clock', x: 11, y: 46, detail: 'A single animation loop runs scroll, springs, canvases and the stage in a fixed order, so the glass never lags the card it belongs to.' },
          { id: 'field', label: 'Light field', x: 38, y: 30, detail: 'Light through moving water. The shader finds which ray lands on each point and brightens it by how tightly the surface squeezed it. Drawn smaller than the screen, then fitted back with a cubic curve so the folds stay smooth.' },
          { id: 'scene', label: 'Scene + words', x: 63, y: 30, detail: 'The light and the oversized type are composed into one texture, and its mip chain is rebuilt every frame. As they come and go, the words break into hundreds of thousands of points of light.' },
          { id: 'glass', label: 'Glass pass', x: 88, y: 14, detail: 'Nine wavelengths go in through the bevel, across the pane and out of the back by Snell’s law. Reflection comes from the index of refraction, and each pane casts a shadow and a line of focused light.' },
          { id: 'svg', label: 'SVG lens', x: 88, y: 46, detail: 'The rails and command line float over live HTML the shader cannot see, so they refract it with a displacement-map filter instead.' },
        ],
        edges: [['dom', 'field'], ['ticker', 'field'], ['field', 'scene'], ['scene', 'glass'], ['scene', 'svg']],
      },
      decisions: [
        { chose: 'Refracting in a shader', over: 'backdrop-filter on every card', because: 'Only Chromium runs SVG filters on a backdrop. The shader gives every browser with WebGL 2 the same glass.' },
        { chose: 'Mip levels for frost', over: 'a separate blur pass', because: 'The blur comes almost free with the texture, and it can vary within a pane: clear at the edge, smoked in the middle.' },
        { chose: 'Dropping resolution when frames run long', over: 'dropping effects', because: 'A slightly softer background is hard to notice. A stutter is not.' },
      ],
      impact: [
        { label: 'Draw calls for each pane of glass', before: 4, after: 2, unit: '' },
        { label: 'Light-field pixels shaded, share of screen', before: 100, after: 64, unit: '%' },
      ],
      impactNote: 'Compared with separate blur, displacement, highlight and shadow passes for each pane, and a full-resolution light field at 1× scale. Phones shade 17%.',
      outcomes: [],
    },
  ],

  roles: [
    {
      id: 'jpmc',
      title: 'Software Engineer II',
      company: 'JPMorganChase',
      period: 'Sep 2025 to now',
      location: 'Bengaluru',
      summary: 'Scalable, high-reliability Java backend systems for global corporate and institutional client onboarding, across international jurisdictions.',
      wins: [
        'Single-handedly architected and delivered an end-to-end backend integration with international statutory corporate registries, automating retrieval and ingestion of legal entity profiles, director/officer structures, beneficial ownership (UBO) hierarchies, and constitutional filing documents. Streamlined cross-border entity verification and eliminated manual document collection bottlenecks',
        'Engineered resilient service-to-service integrations bridging core digital onboarding workflows with downstream treasury and product-provisioning platforms, orchestrating client setup across enterprise treasury channels, wire transfers, and transaction banking services',
        'Architected and evolved fault-tolerant Java and Spring Boot microservices for multi-market international onboarding, enforcing strict contract validation, idempotent RESTful API orchestration, structured document ingestion, automated testing and CI/CD pipelines, and enterprise-grade observability and security controls',
      ],
      skills: ['Java', 'Spring Boot', 'Microservices', 'REST APIs', 'Apache Kafka', 'PostgreSQL', 'AWS', 'System design', 'Low-level design'],
    },
    {
      id: 'sde2',
      title: 'Software Development Engineer II',
      company: 'HighRadius',
      period: 'Jan 2025 to Sep 2025',
      location: 'Hyderabad',
      summary: 'Took slow work out of the database and off the UI machines.',
      wins: [
        'Architected and developed a custom in-memory rules engine in Java, inspired by Drools, eliminating redundant Hibernate/JPA and SQL round-trips, minimizing MySQL load, and accelerating high-volume rule execution',
        'Engineered a workload-redistribution and network-call optimization layer for distributed RESTful APIs across application VMs, alleviating compute bottlenecks and improving application responsiveness by 70%',
        'Eliminated critical bugs in the Redis cache implementation',
      ],
      awards: ['Spot Award, July 2025, for the rules engine and the Redis fixes'],
      skills: ['Java', 'Spring Boot', 'Hibernate', 'High-level design', 'Low-level design', 'Multithreading', 'Performance tuning', 'AWS', 'SQL'],
    },
    {
      id: 'ase2',
      title: 'Associate Software Engineer II',
      company: 'HighRadius',
      period: 'Jan 2024 to Jan 2025',
      location: 'Hyderabad',
      summary: 'Led a migration, and tested what the product could do next.',
      wins: [
        'Led the migration of legacy Java Spring agents to Spring Boot microservices, cutting start-up time by 95% and standardizing production configuration',
        'Architected and built a critical API integration that streamlined data exchange',
        'Architected and delivered proofs of concept and production features for the order-to-cash Collections platform',
      ],
      awards: ['Spot Award, July 2024, for the API integration'],
      skills: ['Java', 'Spring Framework', 'Hibernate', 'Query optimization', 'Multithreading', 'Performance tuning', 'SQL'],
    },
    {
      id: 'ase1',
      title: 'Associate Software Engineer I',
      company: 'HighRadius',
      period: 'Feb 2023 to Jan 2024',
      location: 'Hyderabad',
      summary: 'Joined product engineering on Collections, part of the order-to-cash suite.',
      wins: [
        'Engineered high-throughput, extensible Java ingestion agents that reliably process millions of client invoices under complex business rules',
        'Owned and shipped core backend features on the Collections platform, many now used by more than 500 enterprise clients',
      ],
      skills: ['Java', 'Spring Framework', 'Hibernate', 'Query optimization', 'Multithreading', 'SQL'],
    },
    {
      id: 'atc1',
      title: 'Associate Technical Consultant I',
      company: 'HighRadius',
      period: 'Jul 2022 to Feb 2023',
      location: 'Hyderabad',
      summary: 'First full-time role, between the code and the people who depend on it.',
      wins: [
        'Built and deployed Java diagnostic and workflow tools that automate repetitive triage, cutting manual debugging effort by 30%',
        'Resolved production performance bottlenecks, and turned stakeholders’ system constraints into engineering fixes',
        'Explained technical ideas to non-technical stakeholders, so they could make informed decisions',
      ],
      skills: ['Java', 'Spring Framework', 'Hibernate', 'Query optimization', 'Data structures', 'SQL'],
    },
    {
      id: 'intern',
      title: 'Software Engineer Trainee',
      company: 'HighRadius',
      period: 'Aug 2021 to Jun 2022',
      location: 'Remote internship',
      summary: 'First production code, while still at university.',
      wins: [
        'Enhanced and deployed Java automation agents for enterprise financial workflows, reducing manual workload by 30%',
        'Tracked down and removed performance bottlenecks and critical bugs',
      ],
      skills: ['Java', 'SQL', 'Software design'],
    },
  ],
  education: [
    { school: 'Chandigarh University', detail: 'Bachelor of Engineering, Computer Science and Engineering', period: 'Jun 2018 to May 2022' },
    { school: 'Delhi Public School', detail: 'Non-medical stream' },
  ],
  certificates: [
    { name: 'Grokking the System Design Interview', issuer: 'Design Gurus', date: 'June 2026', href: 'https://www.designgurus.io/certificate/WyI2MzZiMWQwOTNiMjJmYWEzZTg5YjI0OTEiLCI2NWJlNTRjNjc2ODdjNDMyNDRjMzYxODgiXQ==' },
    { name: 'Text Retrieval and Search Engines', issuer: 'University of Illinois Urbana-Champaign', date: 'March 2022', href: 'https://www.coursera.org/account/accomplishments/records/EVQ88JDWTUNH' },
    { name: 'Object Oriented Programming in Java', issuer: 'University of California San Diego', date: 'August 2020', href: 'https://www.coursera.org/account/accomplishments/records/EXQAG9GX5BX7' },
    { name: 'AWS Fundamentals: Going Cloud-Native', issuer: 'Amazon Web Services', date: 'June 2020', href: 'https://www.coursera.org/account/accomplishments/records/FMPT98HLSQS3' },
    { name: 'Cloud Computing Basics (Cloud 101)', issuer: 'LearnQuest', date: 'June 2020', href: 'https://www.coursera.org/account/accomplishments/records/KFJ59FF4LMYT' },
  ],
  languages: ['English', 'Hindi'],
  recommendations: [
    {
      quote: 'He consistently brings clarity and ownership to complex technical problems and delivers with impact.',
      name: 'Harikrishna Konda',
      title: 'Senior Development Manager, HighRadius',
      relation: 'Managed Angad',
    },
    {
      quote: 'One of the most dependable and skilled backend developers I’ve come across.',
      name: 'Udjapana Mahapatra',
      title: 'Senior Software Engineer, MCO',
      relation: 'Senior colleague',
    },
  ],

  contact: {
    before: 'Working on something where the numbers',
    accent: 'really',
    after: 'matter?',
    body: 'Tell me what it does, where it slows down and what it has to get right. I read everything and reply from Bengaluru.',
  },
  email: 'angadsharma99@gmail.com',
  links: [
    { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/angadsharma99/' },
    { id: 'github', label: 'GitHub', href: 'https://github.com/angadhsharma99' },
    { id: 'youtube', label: 'YouTube', href: 'https://www.youtube.com/@AngadSharma' },
    { id: 'x', label: 'X', href: 'https://x.com/angadsharma99' },
  ],
  site: 'https://angadsharma.me',
};

/** The PDF lives in public/. Hosts that rename files can set VITE_RESUME_URL. */
export const RESUME_URL: string = import.meta.env.VITE_RESUME_URL ?? './Angad_Sharma_Resume.pdf';

export const FULL_NAME = `${PROFILE_DATA.firstName} ${PROFILE_DATA.lastName}`;

/** The day this copy was built, which is what the ready-made HTML goes by. */
export const BUILT: number = __BUILT__;
export const yearsSince = (iso: string, at = Date.now()) =>
  (at - new Date(`${iso}T00:00:00+05:30`).getTime()) / (365.25 * 24 * 3600 * 1000);
