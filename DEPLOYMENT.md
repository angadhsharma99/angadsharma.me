# Putting the site online

The build is plain static files for **https://angadsharma.me**. There is no server, no database and no secret to configure. That address is built into the link previews, the canonical tag, `robots.txt` and `sitemap.xml`. To build for another one, set `VITE_SITE_URL`, and change the `url` in `index.html`.

```bash
npm install
npm run build
```

`dist/` is then the finished site.

## Cloudflare Pages

**Direct upload.** This is how the live site is published. In **Workers & Pages** open the project, choose **Create deployment**, and upload the contents of `dist` as a folder or a zip.

**From Git.** Create a **Pages** project, connect the repository, and use these settings:

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Build output directory | `dist` |

The Node version comes from `.nvmrc`. Security headers come from `public/_headers`. The build adds the Content-Security-Policy, because it has to match the finished HTML. If the page ever needs something from another address, add that address to the list in `scripts/prerender.mjs`, or browsers will block it.

A project made for direct upload can't be switched to Git later. It needs a new project.

## Vercel

Import the repository at [vercel.com/new](https://vercel.com/new) and press **Deploy**. The settings are in `vercel.json`.

## After each update

Wait about a minute before opening the site. For a few seconds after an update, Cloudflare can still hand out the previous files. `public/404.html` has to stay: without it, a missing script gets the home page as its answer.

## Checks

- **LinkedIn preview:** paste the address into the [Post Inspector](https://www.linkedin.com/post-inspector/). It also clears an old preview.
- **Search:** submit `sitemap.xml` in [Search Console](https://search.google.com/search-console).

## Changing things

| To change | Do this |
| --- | --- |
| Words, roles, projects | Edit `src/profile.ts` |
| The résumé | Replace `public/Angad_Sharma_Resume.pdf`, same file name |
| The preview picture | Replace `public/og-image.png`, 1200 × 630 |
| The icon | Edit `public/favicon.svg` |
