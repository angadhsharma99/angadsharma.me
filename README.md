# angadsharma.me

The source of **[angadsharma.me](https://angadsharma.me)**, my portfolio. I'm Angad Sharma, Software Engineer II at JPMorganChase in Bengaluru. I build Java backends. This is a personal project and doesn't speak for my employer.

[![The opening screen: ANGAD SHARMA in tall letters behind slabs of smoked glass](docs/hero.jpg)](https://angadsharma.me)

It has no page template and no 3D library. The glass is a WebGL 2 renderer in this repository, and the page runs a small simulated Java service that you can overload and break.

## Things to try

- **Break the service.** Open the [Chaos bay](https://angadsharma.me/#chaos), raise the traffic, bypass the cache or put a fault in one of the three Java apps. The circuit breaker opens, traffic moves to the other two, and every panel on the page shows the same event.
- **Ask it questions.** The [Actuator console](https://angadsharma.me/#actuator) answers `/actuator/health` and a small API over my career. It all runs in the page. Nothing is sent over the network.
- **Change the glass.** The [calibration faders](https://angadsharma.me/#lab) set the renderer's real constants. Turn quartz into diamond and the whole site follows.
- **Open the command line** with `Ctrl+K` or `⌘K`.

| Service mesh | Chaos bay |
| --- | --- |
| ![Requests moving between a gateway, three Java apps, Redis, HikariCP, Kafka and two databases](docs/mesh.jpg) | ![A control panel with a traffic fader, thread and cache switches, and a circuit breaker](docs/bay.jpg) |

## Built with

React 19, TypeScript 7, Vite 8 and WebGL 2. React is the only runtime dependency.

## Run it

You need Node 22.12 or later.

```bash
npm install
npm run dev            # local server with hot reload
npm run build          # type-check, then the finished site in dist/
npm run build:single   # one self-contained file in dist-single/index.html
```

[DEPLOYMENT.md](./DEPLOYMENT.md) covers putting it online.

## How it works

### The glass

Each slab is a chamfered block. The shader sends light through it with Snell's law at nine wavelengths, so colour fringes appear only where the path bends. It then absorbs some of that light as smoked quartz, and adds reflections that depend on the index of refraction. A frame is drawn in this order: wake, light field, drafting grid, oversized type, service-mesh beams, loose light, warp, shadows, slabs.

- **The light** is a caustic: brightness is how much a moving water surface squeezes each patch of light, solved for red, green and blue.
- **The big words settle out of light.** As they arrive and leave, each one is hundreds of thousands of separate points. To spread an even sheet of light over the letters without tearing it, [`photons.ts`](src/engine/photons.ts) works out a landing place for every point first. The same points pour into a button under the pointer.
- **The wake** is a small fluid simulation, stirred by the pointer and by scrolling. It bends the light and the big type, and never the reading text.
- **Floating bars** sit over live HTML that WebGL cannot see, so they use an SVG displacement filter. Only Chromium supports that. Other browsers get plain smoked glass.

### The simulated service

The mesh, the JVM panels, the Chaos bay and the console all read one object, in [`src/jvm/service.ts`](src/jvm/service.ts). It is a small queueing model, not a recording and not a real JVM. Concurrency follows Little's law, waiting time uses Sakasegawa's approximation, and each limit (200 pool threads, 40 connections, 32 cores, the rate limiter) bites where the arithmetic says it should. Every constant is in `MODEL` at the top of the file.

Some experiments:

- Send 100K requests a second to the platform thread pool, then to virtual threads.
- Do the same with the cache bypassed. Virtual threads don't help, because the connection pool is now the limit.
- Put a fault in Java app 2. The breaker opens at 50% failures, waits 5 seconds (Resilience4j's default is 60) and lets ten trial calls through.

### Speed

Cloudflare's Lighthouse test scored the first version **96 on mobile and 99 on desktop** on 24 December 2026. That test machine gets the plain CSS version, because it has no graphics chip.

- **The page arrives finished.** The build renders it once and writes it into the HTML with its styles. React then takes it over one section at a time.
- **The light comes second.** The renderer, the drawings and the simulation start in spare time after the first paint, and the shaders compile without blocking the page.
- **The glass stays with its words.** A phone scrolls the page without waiting for JavaScript, so a canvas fixed to the screen would trail behind the text. On touch screens the canvas is part of the page and travels with it.
- **No CSS variable is written on `<html>` every frame.** One that was made the browser restyle every element on each scroll frame. Removing it cut that work to about a quarter.
- **Slow machines** step the render resolution down until frames are quick enough. Text never blurs.

### Every screen

<img src="docs/phone.jpg" alt="The opening screen on a phone" width="260" align="right">

One layout system covers a 280px folded phone up to a 4K television.

- The stylesheet is written in design pixels, and the build turns them into `rem`. The root size grows with the screen past 1920px.
- Slabs use container queries, so each one lays itself out by its own width.
- Phones get a menu and flat sliders. A swipe up over a slider still scrolls the page.
- Televisions can be driven with a remote. Add `?tv` to the address to try that on a computer.
- With `prefers-reduced-motion`, nothing scrolls smoothly, shears or drifts, and the drawings hold still.
- Without WebGL 2, or without a graphics chip, the page is flat carbon with CSS slabs of the same shape.

<br clear="right">

## Keyboard

| Key | Does |
| --- | --- |
| `⌘K` / `Ctrl+K` | Command line |
| Arrow keys | Move along the section index, or around the service mesh, once focus is there |
| `E` | Copy email |
| `I` | Open LinkedIn |
| `R` | Résumé |
| `L` | Background light: full, dim, off |
| `S` | Sound on or off (always starts off) |
| `C` | Swap the signal colour |
| `D` | Optical debug: surface normals |
| `Esc` | Close whatever is open |

## Where things are

```
index.html            head, link previews, structured data
scripts/prerender.mjs writes the finished page into the HTML
scripts/about.html    the plain page at /about. The build fills in its fonts, address and the Person it describes
src/
  profile.ts          every fact on the site
  engineering.ts      layer notes, schematics and design records
  styles.css          tokens, layout, every component style
  engine/
    stage.ts          WebGL renderer, adaptive resolution, context-loss recovery
    photons.ts        loose light: words that settle, buttons that fill
    shaders.ts        light, wake, grid, type, shadow and glass shaders
    ticker.ts         the only requestAnimationFrame loop
    idle.ts           work that waits for spare time
    input.ts          pointer inertia, wheel scrolling, scroll lock
    spring.ts         damped harmonic springs
    snell.ts          the shader's refraction, shared with the SVG lens
    sound.ts          synthesised clicks, silent until switched on
  jvm/
    service.ts        the simulated service: load, threads, heap, pool, breaker, topic, logs
    flow.ts           the mesh: parts, wires, requests on the move
    actuator.ts       endpoints behind the console
  glass/  ui/  viz/   slabs, interface parts, live drawings
  sections/           the page, top to bottom
```

Three rules keep it working:

1. Text in the first HTML must not depend on the visitor. Use `useVisitor` or `useMedia` for anything that does, such as the time or the screen.
2. The service mesh's layer notes and the case studies tag each point `record` (stated on LinkedIn) or `note` (design reasoning, not a description of any employer's system). Keep the tag true.
3. The big words have their widths listed in `src/glass/StageType.tsx`, so nothing moves when the font arrives. A new word is measured instead.

## Fonts

Big Shoulders Display, Archivo and Martian Mono, trimmed to what the site uses. All three are under the SIL Open Font License. See [src/fonts/README.md](src/fonts/README.md).

## Copyright

© 2026–2027 Angad Sharma. All rights reserved. The code is public so that you can read it, not so that you can reuse it: please ask before copying the code, the design or the text. See [LICENSE](LICENSE).
