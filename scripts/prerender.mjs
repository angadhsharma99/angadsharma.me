/**
 * Last step of `npm run build`. Renders the page once, here, and writes it into dist/index.html with
 * its styles, so a visitor sees the page as soon as the HTML arrives and the script only has to wake
 * it up. The dev server and the one-file build do not need any of this.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const dist = resolve('dist');
const made = resolve('.prerender');

// ---- Just enough of a browser for the modules to load. Effects never run here.
const nothing = () => {};
const media = { matches: false, addEventListener: nothing, removeEventListener: nothing };
class Watcher { observe() {} unobserve() {} disconnect() {} }
const browser = {
  window: globalThis,
  innerWidth: 1280,
  innerHeight: 800,
  devicePixelRatio: 1,
  matchMedia: () => media,
  addEventListener: nothing,
  removeEventListener: nothing,
  location: new URL('https://angadsharma.me/'),
  localStorage: { getItem: () => null, setItem: nothing },
  sessionStorage: { getItem: () => null, setItem: nothing },
  document: { documentElement: { dataset: {} } },
  IntersectionObserver: Watcher,
  ResizeObserver: Watcher,
  CSS: { supports: () => false },
};
for (const [name, value] of Object.entries(browser)) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

const entry = readdirSync(made).find((f) => /^prerender\.m?js$/.test(f));
if (!entry) throw new Error('No .prerender/prerender.js. Run `npm run build`, which makes it first.');
const { page } = await import(pathToFileURL(resolve(made, entry)).href);
const body = page();

let html = readFileSync(resolve(dist, 'index.html'), 'utf8');
/** Every replacement has to hit exactly once, or the build stops. */
const swap = (from, to) => {
  const parts = html.split(from);
  if (parts.length !== 2) throw new Error(`Expected one match for ${from}, found ${parts.length - 1}`);
  html = parts.join(to);
};

// ---- Styles go inside the page: one trip to the server less, and never a page without its styles.
const link = html.match(/[ \t]*<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>\n?/);
if (!link) throw new Error('No stylesheet in dist/index.html');
const css = readFileSync(resolve(dist, link[1]), 'utf8').replace(/url\((['"]?)\.\//g, 'url($1./assets/');
swap(link[0], '');
swap('</head>', `<style>${css}</style>\n  </head>`);
rmSync(resolve(dist, link[1]));

// ---- The two fonts in the first screenful are asked for straight away.
const fonts = readdirSync(resolve(dist, 'assets')).filter((f) => /^(big-shoulders|archivo).*\.woff2$/.test(f)).sort().reverse();
if (fonts.length !== 2) throw new Error(`Expected two fonts to preload, found ${fonts.length}`);
swap('<meta name="viewport"', `${fonts.map((f) => `<link rel="preload" href="./assets/${f}" as="font" type="font/woff2" crossorigin />`).join('\n    ')}\n    <meta name="viewport"`);

// ---- The page is readable without its script, so words and fonts go first.
swap('<script type="module" crossorigin', '<script type="module" fetchpriority="low" crossorigin');

// ---- Two things about the layout depend on the screen, so they are settled before the first paint:
// the height of the sideways Work section (see Work.tsx) and which way the faders lie (see Fader.tsx).
// Without this the page would change length as it wakes, and a reload would land in the wrong place.
const settle = `(function(){var m=function(q){return matchMedia(q).matches},b=document.querySelector('.run');\
if(m('(min-width: 1021px) and (min-height: 600px)')&&!m('(prefers-reduced-motion: reduce)')){b.setAttribute('data-h','');b.style.height=Math.max(0,b.querySelector('.track').scrollWidth-innerWidth)+innerHeight+'px'}\
if(m('(hover: none) and (pointer: coarse), (max-width: 640px)'))document.querySelectorAll('.fader').forEach(function(f){f.classList.add('flat')})})()`;
swap('<div id="root"></div>', `<div id="root">${body}</div>\n    <script>${settle}</script>`);
writeFileSync(resolve(dist, 'index.html'), html);

// ---- The plain page about me. It has no script, and the same Person as the front page, so search engines
// and AI answers see one Angad with several profiles, not several Angads.
const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
const profilePage = graph.find((n) => n['@type'] === 'ProfilePage');
const [display, text] = fonts.map((f) => `/assets/${f}`);
const about = readFileSync(resolve('scripts/about.html'), 'utf8')
  .replaceAll('__DISPLAY__', display)
  .replaceAll('__TEXT__', text)
  .replaceAll('__SITE__', graph.find((n) => n['@type'] === 'WebSite').url.replace(/\/$/, ''))
  .replaceAll('__TODAY__', new Date().toISOString().slice(0, 10))
  .replace('__PERSON__', JSON.stringify(profilePage.mainEntity));
if (/__[A-Z]+__/.test(about)) throw new Error('Something in about.html was not filled in');
writeFileSync(resolve(dist, 'about.html'), about);

// ---- What the page may load, and nothing else. The inline script above is allowed by its fingerprint, so
// this is worked out from the finished HTML. Cloudflare adds its visitor counter from its own address.
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
if (inline.length !== 1) throw new Error(`Expected one inline script, found ${inline.length}`);
const policy = [
  "default-src 'none'",
  `script-src 'self' ${inline.join(' ')} https://static.cloudflareinsights.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://cloudflareinsights.com",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');
const headers = readFileSync(resolve(dist, '_headers'), 'utf8').split('\n/*\n');
if (headers.length !== 2) throw new Error('Expected one /* block in _headers');
writeFileSync(resolve(dist, '_headers'), headers.join(`\n/*\n  Content-Security-Policy: ${policy}\n`));
rmSync(made, { recursive: true, force: true });

const kb = (n) => `${(n / 1024).toFixed(0)} kB`;
console.log(`prerendered dist/index.html: ${kb(html.length)}, of which page ${kb(body.length)} and styles ${kb(css.length)}`);
