import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
// @ts-expect-error Node's own types are not installed. This file only ever runs in Node.
import { readFileSync } from 'node:fs';

/**
 * The stylesheet is written in design pixels. This turns every length over 2px into rem at build
 * time, so one root font size scales the whole sheet on very large screens. Hairlines stay 1px.
 * Media queries keep real pixels. Container queries scale with everything else.
 */
const PX = /(-?\d*\.?\d+)px/g;
const toRem = (text: string) => text.replace(PX, (all, n: string) => (Math.abs(Number(n)) > 2 ? `${+(Number(n) / 16).toFixed(5)}rem` : all));
const designPixels = {
  postcssPlugin: 'design-pixels',
  Declaration(d: { prop: string; value: string; parent?: object }) {
    const selector = (d.parent as { selector?: string } | undefined)?.selector ?? '';
    // Lettering inside an SVG is in the drawing's own units and already scales with it.
    if (d.prop.startsWith('font') && selector.includes('.arch')) return;
    if (d.value.includes('px')) {
      const next = toRem(d.value);
      if (next !== d.value) d.value = next;
    }
  },
  AtRule: {
    container(rule: { params: string }) {
      if (rule.params.includes('px')) rule.params = toRem(rule.params);
    },
  },
};

/** Where the site lives. Link previews need full URLs. Set VITE_SITE_URL to build for another address. */
declare const process: { env: Record<string, string | undefined> };
const site = (process.env.VITE_SITE_URL || 'https://angadsharma.me').replace(/\/+$/, '');

const today = new Date().toISOString().slice(0, 10);

/** Fills in __SITE__ and __TODAY__ in index.html, and writes robots.txt and sitemap.xml. */
const siteAddress = (single: boolean): Plugin => ({
  name: 'site-address',
  transformIndexHtml(html) {
    if (single) {
      // One file has no neighbours, so the icon goes inside it.
      const icon = encodeURIComponent(String(readFileSync('public/favicon.svg', 'utf8')));
      html = html.replace('./favicon.svg', `data:image/svg+xml,${icon}`).replace(/^.*apple-touch-icon.*\n/m, '');
    }
    return html.replaceAll('__SITE__', site).replaceAll('__TODAY__', today);
  },
  generateBundle() {
    if (single) return;
    this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n` });
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}/</loc><lastmod>${today}</lastmod></url>\n  <url><loc>${site}/about</loc><lastmod>${today}</lastmod></url>\n</urlset>\n` });
  },
});

// `npm run build` makes a normal static site in dist/, then scripts/prerender.mjs writes the page into its HTML.
// `npm run build:single` makes one self-contained index.html in dist-single/.
export default defineConfig(({ mode, isSsrBuild }) => {
  const single = mode === 'single';
  return {
    base: './',
    // To the day, so the page and the script that takes it over always agree.
    define: { __BUILT__: Math.floor(Date.now() / 864e5) * 864e5 },
    plugins: [react(), ...(isSsrBuild ? [] : [siteAddress(single)]), ...(single ? [viteSingleFile()] : [])],
    css: { transformer: 'postcss', postcss: { plugins: [designPixels] } },
    build: {
      target: 'es2022',
      outDir: isSsrBuild ? '.prerender' : single ? 'dist-single' : 'dist',
      copyPublicDir: !isSsrBuild,
      assetsInlineLimit: single ? 1e8 : 4096,
    },
  };
});
