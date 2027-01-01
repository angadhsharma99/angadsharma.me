import { frameState, motion, onResize, onTick, PRIORITY } from './ticker';
import { pointer, scroll } from './input';
import { optics } from './optics';
import { clamp, smoothstep } from './spring';
import { shear } from './kinetic';
import { grid } from './grid';
import { signalRgb } from './theme';
import type { Cut } from './lensmap';
import { PHOTON_FS, PHOTON_VS, planFor, pour, settled, stepPour } from './photons';
import {
  BEAM_FS,
  BEAM_VS,
  BLIT_FS,
  CAST_FS,
  FIELD_FS,
  FULLSCREEN_VS,
  GATHER_FS,
  GLASS_FS,
  GLASS_VS,
  SCENE_FS,
  TYPE_FS,
  TYPE_VS,
  WAKE_FS,
  WARP_FS,
} from './shaders';

/** A slab of glass. React owns the DOM element; the stage draws the optics under it. */
export interface Pane {
  el: HTMLElement;
  /** Corner cuts in design px: top left, top right, bottom right, bottom left. */
  cut: Cut;
  bevel: number;
  /** Optical thickness in design px. Larger means a stronger bend. */
  thickness: number;
  /** Multiplier on the global frost setting. */
  frost: number;
  /** 0–1: how much light the pane lets through. Lower keeps copy readable. */
  body: number;
  /** Radians, written by the tilt springs. */
  tiltX: number;
  tiltY: number;
  /** Extra turn in radians, set by the horizontal showcase. */
  warpY: number;
  opacity: number;
  visible: boolean;
}

/** A word drawn into the scene, positioned by an ordinary DOM element. */
export interface StageWord {
  el: HTMLElement;
  text: string;
  alpha: number;
  /** 0–1: how strongly the moving light tints the letterforms. */
  lit: number;
  /** Vertical drift against scroll, as a fraction of distance from screen centre. */
  parallax: number;
  /** Letter colour, 0–1 RGB. */
  tone: readonly [number, number, number];
  /** How far fast scrolling leans it. 0 keeps it upright. */
  sway: number;
  reveal: number;
  /** Comes apart into loose light as it leaves the screen, and settles back as it returns. */
  loose: boolean;
  /** First on the page. It is whole at the top, however low it stands. */
  opens: boolean;
  dirty: boolean;
  visible: boolean;
}

/** Light drawn straight into the scene, under the glass: the wires and packets of the service mesh. */
export interface Beams {
  el: HTMLElement;
  visible: boolean;
  /** Writes eight floats a segment: x0, y0, x1, y1, width, strength, tone, fade. Returns how many segments. */
  write(out: Float32Array, limit: number): number;
}
const BEAM_LIMIT = 900;

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Program {
  program: WebGLProgram;
  shaders: WebGLShader[];
  u: Uniforms;
}
interface Target {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}
interface WordTexture {
  /** Where loose light lands on it, and how much of its box is ink. */
  plan: WebGLTexture | null;
  cover: number;
  tex: WebGLTexture;
  pad: number;
  w: number;
  h: number;
}

interface Loose {
  t: WordTexture;
  r: DOMRect;
  drift: number;
  s: number;
  dir: number;
  tone: StageWord['tone'];
}

interface VisiblePane {
  pane: Pane;
  r: DOMRect;
  /** Rendered size over layout size, for cards that are scaled. */
  zoom: number;
}

/** Just enough noise to keep the dark gradients from banding. Any more and it shows on the letters. */
const GRAIN = 0.006;

const panes = new Set<Pane>();
const words = new Set<StageWord>();
const beams = new Set<Beams>();

const nearby = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      const item = observed.get(e.target);
      if (item) item.visible = e.isIntersecting;
    }
  },
  { rootMargin: '240px' },
);
const observed = new Map<Element, { visible: boolean }>();

export function addPane(pane: Pane): () => void {
  panes.add(pane);
  observed.set(pane.el, pane);
  nearby.observe(pane.el);
  return () => {
    panes.delete(pane);
    observed.delete(pane.el);
    nearby.unobserve(pane.el);
  };
}

export function addWord(word: StageWord): () => void {
  words.add(word);
  observed.set(word.el, word);
  nearby.observe(word.el);
  return () => {
    words.delete(word);
    observed.delete(word.el);
    nearby.unobserve(word.el);
  };
}

export function addBeams(set: Beams): () => void {
  beams.add(set);
  observed.set(set.el, set);
  nearby.observe(set.el);
  return () => {
    beams.delete(set);
    observed.delete(set.el);
    nearby.unobserve(set.el);
  };
}

/** The light field is drawn this many times smaller than the page, each way, by tier. */
const FIELD_DIVISOR = [1.25, 1.6, 2.4, 2.4, 2.4];
/** Most points of loose light in the air for one word. */
const PHOTONS = { desk: 480_000, touch: 130_000 };
/** Share of them a slower machine gets, by tier. */
const SHARE = [1, 0.7, 0.5, 0.35, 0.22];

/** Most pixels the stage will draw in a frame. A 4K screen gets the same work as a sharp laptop. */
const BUDGET = { desk: 4_200_000, touch: 1_700_000 };
/**
 * A finger scrolls the page without waiting for JavaScript, so a canvas fixed to the screen would
 * always trail the text by a frame or two, and the slabs would slide about under their own words.
 * On touch screens the canvas is part of the page instead: it travels with the text, and only has
 * to catch up at its edges. This is how much taller than the screen it is, in px.
 */
const SPARE = 136;
/** Seconds the wake is kept running after the last push. By then it has died down to nothing. */
const WAKE_LASTS = 5;
/**
 * Steps down for slower machines. `lite` drops the lens effect on the floating bars, which the
 * browser's compositor pays for, not this canvas. `taps` is wavelengths traced through the glass.
 */
const TIERS = [
  { scale: 1, taps: 9, lite: false },
  { scale: 0.85, taps: 7, lite: false },
  { scale: 0.85, taps: 5, lite: true },
  { scale: 0.68, taps: 5, lite: true },
  { scale: 0.54, taps: 4, lite: true },
];
const TIER_KEY = 'career-os:tier';
const coarse = window.matchMedia('(hover: none) and (pointer: coarse)');

/** How quickly the light drifts when the flow fader stands at one. */
const PACE = 1.35;
/** Seconds for the light and the glass to come up around a page that is already readable. */
const ARRIVAL = 0.6;

/** Live numbers for the case study and the debug readout. */
export const stageStats = { panes: 0, scale: 1, supported: false };

/** Some browsers hand over a WebGL that the processor has to imitate, a hundred times too slow for this. */
function drawnByProcessor(gl: WebGL2RenderingContext): boolean {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

export class Stage {
  private gl: WebGL2RenderingContext;
  private field!: Program;
  private blit!: Program;
  private type!: Program;
  private glass!: Program;
  private cast!: Program;
  private scene!: Program;
  private warp!: Program;
  private beam!: Program;
  private photon: Program | null = null;
  private gather: Program | null = null;
  private air: Target | null = null;
  private noArray!: WebGLVertexArrayObject;
  private beamArray!: WebGLVertexArrayObject;
  private beamBuffer!: WebGLBuffer;
  private beamData = new Float32Array(BEAM_LIMIT * 8);
  private wake: Program | null = null;
  private wakeTargets: [Target, Target] | null = null;
  private lastPointer = { x: 0, y: 0 };
  private awake = 0;
  /** Extra canvas height, and how far below the top of the canvas the screen begins. Both 0 when fixed. */
  private spare = 0;
  private drop = 0;
  private placed = '';
  private fieldTarget!: Target;
  private rawTarget!: Target;
  private sceneTarget!: Target;
  private textures = new Map<StageWord, WordTexture>();
  private tier = 0;
  /** Average frame before the first step down, to check that stepping was worth it. */
  private first = 0;
  /** Time not yet drawn, when a frame has been skipped. */
  private owed = 0;
  private skipped = false;
  private lockedQuality: number | null = null;
  private slowFrames = 0;
  private settle = 0;
  private frozen = false;
  private width = 0;
  private height = 0;
  private scale = 1;
  private time = 40;
  /** Whether any word is part letters, part light just now. */
  private inAir = false;
  /** Share of the points in the air, thinned on a slower machine. */
  private density = 0.8;
  private lost = false;
  /** Programs still being compiled by the driver. */
  private pending: Program[] = [];
  /** 0–1 while the light comes up. */
  private arrived = 0;
  private stopTick: () => void;
  private resize = onResize(() => this.layout());

  /**
   * `settled` is told once whether the stage can draw. Until then the page looks after itself. A
   * machine that would have to draw all this without a graphics chip gets the plain CSS version.
   */
  static create(canvas: HTMLCanvasElement, settled: (works: boolean) => void): Stage | null {
    const forced = new URLSearchParams(location.search).has('quality');
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: !forced,
    });
    if (gl && (forced || !drawnByProcessor(gl))) {
      try {
        return new Stage(canvas, gl, settled);
      } catch (error) {
        console.error(error);
      }
    }
    settled(false);
    return null;
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    private settled: (works: boolean) => void,
  ) {
    this.gl = gl;
    const q = Number(new URLSearchParams(location.search).get('quality'));
    if (q > 0) this.lockedQuality = q;
    else {
      try {
        this.setTier(Math.min(TIERS.length - 1, Math.max(0, Number(sessionStorage.getItem(TIER_KEY)) || 0)));
      } catch {
        // Storage can be blocked. Start sharp.
      }
    }
    this.start();
    canvas.toggleAttribute('data-page', coarse.matches);
    this.layout();
    this.resize.observe(document.documentElement);
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.stopTick = onTick((dt) => (this.pending.length ? this.finish() : this.render(dt)), PRIORITY.stage);
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
  };
  private onRestored = () => {
    this.lost = false;
    this.textures.clear();
    this.start();
    this.width = 0;
    this.layout();
  };

  /** Hands a program to the driver and does not wait. Asking for the result too early would block the page. */
  private compile(vs: string, fs: string): Program {
    const { gl } = this;
    const program = gl.createProgram();
    const shaders: WebGLShader[] = [];
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const shader = gl.createShader(kind);
      if (!shader) throw new Error('Could not create a shader');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      shaders.push(shader);
    }
    gl.bindAttribLocation(program, 0, 'a_pos');
    gl.bindAttribLocation(program, 1, 'a_seg');
    gl.bindAttribLocation(program, 2, 'a_look');
    gl.linkProgram(program);
    const made: Program = { program, shaders, u: {} };
    this.pending.push(made);
    return made;
  }

  /** Takes in one finished program a frame. When the last is in, the stage can draw. */
  private finish() {
    const { gl } = this;
    const [p] = this.pending;
    if (this.lost) return;
    const side = gl.getExtension('KHR_parallel_shader_compile');
    if (side && !gl.getProgramParameter(p.program, side.COMPLETION_STATUS_KHR)) return;
    if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) {
      if (gl.isContextLost()) return;
      for (const s of p.shaders) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(`Shader: ${gl.getShaderInfoLog(s)}`);
      console.error(`Link: ${gl.getProgramInfoLog(p.program)}`);
      this.stopTick();
      this.settled(false);
      return;
    }
    const count = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p.program, i);
      if (info) p.u[info.name] = gl.getUniformLocation(p.program, info.name);
    }
    p.shaders.splice(0).forEach((s) => gl.deleteShader(s));
    this.pending.shift();
    if (this.pending.length) return;
    stageStats.supported = true;
    this.settled(true);
    this.render(0);
  }

  private start() {
    const { gl } = this;
    this.pending = [];
    this.field = this.compile(FULLSCREEN_VS, FIELD_FS);
    this.blit = this.compile(FULLSCREEN_VS, BLIT_FS);
    this.type = this.compile(TYPE_VS, TYPE_FS);
    this.glass = this.compile(GLASS_VS, GLASS_FS);
    this.cast = this.compile(GLASS_VS, CAST_FS);
    this.scene = this.compile(FULLSCREEN_VS, SCENE_FS);
    this.warp = this.compile(FULLSCREEN_VS, WARP_FS);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.beam = this.compile(BEAM_VS, BEAM_FS);
    this.beamArray = gl.createVertexArray();
    this.beamBuffer = gl.createBuffer();
    gl.bindVertexArray(this.beamArray);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.beamBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.beamData.byteLength, gl.DYNAMIC_DRAW);
    for (const i of [1, 2]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    this.noArray = gl.createVertexArray();
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.fieldTarget = this.target();
    this.rawTarget = this.target(false);
    this.sceneTarget = this.target();
    // The wake needs signed, fine-grained values. Without half-float targets it is left out.
    this.wake = null;
    this.wakeTargets = null;
    this.photon = this.gather = this.air = null;
    if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) {
      this.wake = this.compile(FULLSCREEN_VS, WAKE_FS);
      this.wakeTargets = [this.target(false), this.target(false)];
      // So does loose light: each point is far too faint for eight bits.
      this.photon = this.compile(PHOTON_VS, PHOTON_FS);
      this.gather = this.compile(FULLSCREEN_VS, GATHER_FS);
      this.air = this.target(false);
    }
  }

  private target(mips = true): Target {
    const { gl } = this;
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { fbo, tex, w: 0, h: 0 };
  }

  private sizeTarget(t: Target, w: number, h: number, half = false) {
    if (t.w === w && t.h === h) return;
    const { gl } = this;
    t.w = w;
    t.h = h;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  }

  private layout() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.spare = coarse.matches ? SPARE : 0;
    const scale = this.lockedQuality ?? this.ceiling(w, h) * TIERS[this.tier].scale;
    if (w === this.width && h === this.height && scale === this.scale) return;
    if (w !== this.width) words.forEach((word) => (word.dirty = true));
    this.width = w;
    this.height = h;
    this.scale = scale;
    stageStats.scale = scale;
    const pw = Math.max(2, Math.round(w * scale));
    const ph = Math.max(2, Math.round(h * scale));
    this.canvas.width = pw;
    this.canvas.height = ph;
    this.sizeTarget(this.rawTarget, pw, ph);
    this.sizeTarget(this.sceneTarget, pw, ph);
    this.wakeTargets?.forEach((t) => this.sizeTarget(t, Math.max(32, Math.round(w / 7)), Math.max(32, Math.round(h / 7)), true));
    const by = coarse.matches ? 2.4 : FIELD_DIVISOR[this.tier];
    this.sizeTarget(this.fieldTarget, Math.max(2, Math.round(w / by)), Math.max(2, Math.round(h / by)), !!this.air);
    const air = Math.min(1.5, scale);
    if (this.air) this.sizeTarget(this.air, Math.max(2, Math.round(w * air)), Math.max(2, Math.round(h * air)), true);
  }

  /** Device pixels to a CSS pixel before any stepping down: never over 2, and never more than the budget. */
  private ceiling(w: number, h: number) {
    return Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((coarse.matches ? BUDGET.touch : BUDGET.desk) / Math.max(1, w * h)));
  }

  /**
   * Steps the picture down when frames run long. It never touches layout or text. If the last step
   * has not helped either, the display itself is capped (a phone saving battery, say), so the
   * original sharpness comes back and stays.
   */
  private adapt(dt: number) {
    if (this.lockedQuality !== null) return;
    if (this.inAir) {
      // Loose light is heavy but brief. Thin it out before anything that stays on the screen loses sharpness.
      if (frameState.average > 19.5) this.density = Math.max(0.2, this.density * (1 - dt * 1.6));
      this.slowFrames = 0;
      this.settle = 0.6;
      return;
    }
    if (this.frozen) return;
    this.settle += dt;
    if (this.settle < 1.2) return;
    this.slowFrames = frameState.average > 20.5 ? this.slowFrames + 1 : 0;
    if (this.slowFrames <= 36) return;

    const now = frameState.average;
    if (this.tier === 0) this.first = now;
    if (this.tier === TIERS.length - 1) {
      if (now > this.first * 0.9) this.setTier(0);
      this.frozen = true;
    } else this.setTier(this.tier + 1);
    this.slowFrames = 0;
    this.settle = 0;
    this.layout();
  }

  private setTier(tier: number) {
    this.tier = tier;
    document.documentElement.toggleAttribute('data-lite', TIERS[tier].lite);
    try {
      sessionStorage.setItem(TIER_KEY, String(tier));
    } catch {
      // It will be worked out again next time.
    }
  }

  private rasterize(word: StageWord) {
    const { gl } = this;
    const css = getComputedStyle(word.el);
    const box = { w: word.el.offsetWidth, h: word.el.offsetHeight };
    if (!box.w || !box.h) return;
    const size = parseFloat(css.fontSize);
    const pad = Math.ceil(size * 0.12);
    const limit = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    const dpr = Math.min(window.devicePixelRatio || 1, 2, limit / (box.w + pad * 2));
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((box.w + pad * 2) * dpr);
    canvas.height = Math.ceil((box.h + pad * 2) * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    if ('letterSpacing' in ctx && css.letterSpacing !== 'normal') ctx.letterSpacing = css.letterSpacing;
    ctx.fillStyle = '#fff';
    const m = ctx.measureText(word.text);
    const ascent = m.fontBoundingBoxAscent;
    const descent = m.fontBoundingBoxDescent;
    ctx.translate(pad, pad + (box.h - (ascent + descent)) / 2 + ascent);
    ctx.scale(box.w / m.width, 1); // absorbs sub-pixel differences with the DOM
    ctx.fillText(word.text, 0, 0);

    const old = this.textures.get(word);
    const tex = old?.tex ?? gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (old?.plan) gl.deleteTexture(old.plan);
    let plan: WebGLTexture | null = null;
    let cover = 0;
    if (word.loose && this.photon && !motion.reduced) {
      const p = planFor(canvas);
      cover = p.cover;
      plan = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, plan);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, p.w, p.h, 0, gl.RG, gl.FLOAT, p.data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    this.textures.set(word, { tex, plan, cover, pad, w: box.w, h: box.h });
    word.dirty = false;
  }

  private use(p: Program) {
    this.gl.useProgram(p.program);
    return p.u;
  }

  /** Nothing is moving but the light itself. */
  private resting() {
    if (Math.abs(scroll.velocity) > 3 || Math.abs(pointer.vx) + Math.abs(pointer.vy) > 0.05) return false;
    for (const set of beams) if (set.visible) return false;
    for (const word of words) if (word.visible && (word.dirty || (word.reveal > 0 && word.reveal < 1))) return false;
    for (const pane of panes) if (pane.visible && (pane.tiltX || pane.tiltY)) return false;
    return !this.inAir && pour.amount < 0.01 && pour.age > 2;
  }

  /**
   * Lays the canvas over the part of the page on the screen, with most of the spare height ahead of
   * the scroll. It steps in whole canvas pixels, so edges and grid lines do not shimmer.
   */
  private place() {
    if (!this.spare) return;
    const ahead = 0.5 - 0.42 * clamp(scroll.velocity / 900, -1, 1);
    const last = Math.max(0, document.body.offsetHeight - this.height);
    const top = Math.round(clamp(scroll.y - this.spare * ahead, 0, last) * this.scale) / this.scale;
    this.drop = scroll.y - top;
    const next = `translate3d(0,${top}px,0)`;
    if (next !== this.placed) this.canvas.style.transform = this.placed = next;
  }

  private render(step: number) {
    if (this.lost) return;
    // H is the canvas, view is the screen. They only differ on touch screens.
    const { gl, width: W, height: H } = this;
    const view = H - this.spare;
    this.adapt(step);
    // A phone, or a machine that is working hard, draws slow light at half rate and saves the rest.
    this.skipped = !this.skipped && (this.tier > 0 || coarse.matches) && this.resting();
    this.owed += step;
    this.arrived = motion.reduced ? 1 : Math.min(1, this.arrived + step / ARRIVAL);
    if (this.skipped && this.arrived === 1) return;
    const arrival = 1 - (1 - this.arrived) ** 3;
    const dt = Math.min(this.owed, 0.05);
    this.owed = 0;
    this.place();
    const { drop } = this;
    if (!motion.reduced) this.time += dt * optics.flow * PACE;

    const signal = signalRgb();
    const sig: [number, number, number] = [signal[0] / 255, signal[1] / 255, signal[2] / 255];

    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    const stirred = this.stir(dt, W, H);

    // 1. Light
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldTarget.fbo);
    gl.viewport(0, 0, this.fieldTarget.w, this.fieldTarget.h);
    let u = this.use(this.field);
    gl.uniform2f(u.u_res, W, view);
    gl.uniform2f(u.u_screen, H / view, 1 - (H - drop) / view);
    gl.uniform2f(u.u_ptr, pointer.sx / W, 1 - pointer.sy / view);
    gl.uniform2f(u.u_ptrv, clamp(pointer.vx / 60, -1, 1), clamp(-pointer.vy / 60, -1, 1));
    gl.uniform1f(u.u_time, this.time);
    gl.uniform1f(u.u_scroll, scroll.y / view);
    gl.uniform1f(u.u_vel, motion.reduced ? 0 : shear.value);
    gl.uniform1f(u.u_ambient, optics.ambient * arrival);
    gl.uniform1f(u.u_mood, scroll.progress);
    gl.uniform1f(u.u_disp, optics.dispersion);
    gl.uniform3f(u.u_sig, ...sig);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTarget.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    // 2. Scene: light, drafting grid, oversized words
    const pw = this.canvas.width;
    const ph = this.canvas.height;
    // Still water needs no wake pass, so the scene is drawn straight where the glass will read it.
    gl.bindFramebuffer(gl.FRAMEBUFFER, stirred ? this.rawTarget.fbo : this.sceneTarget.fbo);
    gl.viewport(0, 0, pw, ph);
    u = this.use(this.scene);
    gl.uniform1i(u.u_tex, 0);
    gl.uniform2f(u.u_view, W, H);
    gl.uniform4f(u.u_grid, grid.gutter, grid.column, grid.row, scroll.y - drop);
    gl.uniform1f(u.u_cols, grid.cols);
    gl.uniform1f(u.u_lines, arrival);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.BLEND);
    for (const word of words) if (word.visible && word.dirty) this.rasterize(word);
    u = this.use(this.type);
    gl.uniform1i(u.u_tex, 0);
    gl.uniform1i(u.u_field, 1);
    gl.uniform2f(u.u_view, W, H);
    gl.uniform2f(u.u_canvas, pw, ph);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTarget.tex);
    gl.activeTexture(gl.TEXTURE0);
    const air: Loose[] = [];
    for (const word of words) {
      const t = this.textures.get(word);
      if (!word.visible || !t || word.reveal <= 0) continue;
      const r = word.el.getBoundingClientRect();
      const centre = r.top + r.height / 2 - view / 2;
      const drift = motion.reduced ? 0 : centre * word.parallax;
      const lean = motion.reduced ? 0 : shear.value * word.sway;
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.uniform4f(u.u_rect, r.left - t.pad, r.top + drop - t.pad + drift, r.width + t.pad * 2, r.height + t.pad * 2);
      gl.uniform1f(u.u_skew, lean * r.height * 0.2);
      gl.uniform1f(u.u_stretch, Math.abs(lean) * 0.07);
      gl.uniform3f(u.u_tone, word.tone[0], word.tone[1], word.tone[2]);
      let whole = word.reveal;
      if (t.plan) {
        const way = settled((r.top + r.height / 2) / view, word.opens);
        whole = Math.min(whole, way.s);
        if (whole < 1) air.push({ t, r, drift, s: whole, dir: way.dir, tone: word.tone });
      }
      gl.uniform1f(u.u_alpha, word.alpha * (t.plan ? smoothstep(0.84, 1, whole) : 1));
      gl.uniform1f(u.u_reveal, t.plan ? 1 : word.reveal);
      gl.uniform1f(u.u_lit, word.lit);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    for (const word of this.textures.keys()) {
      if (!words.has(word)) {
        const gone = this.textures.get(word)!;
        gl.deleteTexture(gone.tex);
        if (gone.plan) gl.deleteTexture(gone.plan);
        this.textures.delete(word);
      }
    }
    this.drawBeams(W, H, sig);
    // 3. The wake pushes the whole scene around, type and grid included
    if (stirred) {
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneTarget.fbo);
      u = this.use(this.warp);
      gl.uniform1i(u.u_tex, 0);
      gl.uniform1i(u.u_wake, 1);
      gl.uniform1f(u.u_disp, optics.dispersion);
      gl.uniform1f(u.u_spec, optics.specular);
      gl.uniform2f(u.u_px, 1 / stirred.w, 1 / stirred.h);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, stirred.tex);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.rawTarget.tex);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND);
    }
    // Loose light goes on after that. A point is so small that the wake would only split it into red, green and blue.
    this.drawAir(air, dt, W, H);

    // 4. Shadows and focused light, laid on the scene before anything refracts it
    const live = this.visiblePanes(H, drop);
    u = this.use(this.cast);
    gl.uniform2f(u.u_view, W, H);
    gl.uniform1f(u.u_ior, optics.ior);
    for (const v of live) {
      // Bigger panes float higher, so their shadows fall further.
      const lift = clamp(Math.min(v.r.width, v.r.height) * 0.11, 10 * grid.unit, 34 * grid.unit);
      this.shape(u, v, lift * 4);
      gl.uniform1f(u.u_height, lift);
      gl.uniform1f(u.u_frost, optics.frost * v.pane.frost * grid.unit);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTarget.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    // 5. The page: scene, then each slab refracting it
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.copyToFrame();
    this.drawGlass(live, W, H);
    stageStats.panes = live.length;
  }

  /** Loose light: words on their way in or out, and what the button under the pointer is catching. */
  private drawAir(air: Loose[], dt: number, W: number, H: number) {
    if (!this.photon || !this.gather || !this.air || motion.reduced) return;
    stepPour(dt);
    const view = H - this.spare;
    const catching = pour.last && pour.amount > 0.01 ? pour.last.getBoundingClientRect() : null;
    const thrown = pour.burst && pour.age < 2 ? pour.burst.getBoundingClientRect() : null;
    this.inAir = air.some((a) => a.s > 0);
    if (!this.inAir && !catching && !thrown) return;
    const { gl, drop } = this;
    const fine = this.air.w / W;
    const share = (coarse.matches ? PHOTONS.touch : PHOTONS.desk) * (this.lockedQuality === null ? Math.min(SHARE[this.tier], this.density) : 1);
    const size = Math.max(1, Math.round(1.6 * fine));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.air.fbo);
    gl.viewport(0, 0, this.air.w, this.air.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(this.noArray);
    let u = this.use(this.photon);
    gl.uniform1i(u.u_plan, 0);
    gl.uniform2f(u.u_view, W, H);
    gl.uniform1f(u.u_t, this.time);
    gl.uniform1f(u.u_size, size);
    /** Brightness per point, so that `n` of them spread over `area` CSS px come to `level`. */
    const gain = (area: number, n: number, level: number) => (3 * level * area * fine * fine) / (n * size * size);
    gl.uniform1i(u.u_mode, 0);
    for (const a of air) {
      if (a.s <= 0 || !a.t.plan) continue;
      const w = a.r.width + a.t.pad * 2;
      const h = a.r.height + a.t.pad * 2;
      const n = Math.round((share * clamp(w / 1100, 0.35, 1)) / 3) * 3;
      gl.bindTexture(gl.TEXTURE_2D, a.t.plan);
      gl.uniform4f(u.u_rect, a.r.left - a.t.pad, a.r.top + drop - a.t.pad + a.drift, w, h);
      gl.uniform1f(u.u_s, a.s);
      gl.uniform1f(u.u_dir, a.dir);
      gl.uniform1f(u.u_gain, gain(w * h * a.t.cover, n, 1.5 * a.tone[0]));
      gl.drawArrays(gl.POINTS, 0, n);
    }
    gl.uniform1f(u.u_size, 1);
    const dust = (area: number, n: number, level: number) => (3 * level * area * fine * fine) / n;
    if (catching) {
      const n = Math.round((share * 0.06) / 3) * 3;
      gl.uniform1i(u.u_mode, 1);
      gl.uniform4f(u.u_to, catching.left, catching.top + drop, catching.width, catching.height);
      gl.uniform1f(u.u_pour, pour.amount);
      gl.uniform1f(u.u_gain, dust(catching.width * view * 0.12, n, 0.42));
      gl.drawArrays(gl.POINTS, 0, n);
    }
    if (thrown) {
      const n = Math.round((share * 0.05) / 3) * 3;
      gl.uniform1i(u.u_mode, 2);
      gl.uniform4f(u.u_to, thrown.left, thrown.top + drop, thrown.width, thrown.height);
      gl.uniform3f(u.u_burst, 0, 0, pour.age);
      gl.uniform1f(u.u_gain, dust(thrown.width * thrown.height * 2.2, n, 0.8));
      gl.drawArrays(gl.POINTS, 0, n);
    }
    gl.bindVertexArray(null);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneTarget.fbo);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    u = this.use(this.gather);
    gl.uniform1i(u.u_tex, 0);
    gl.bindTexture(gl.TEXTURE_2D, this.air.tex);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private drawBeams(W: number, H: number, sig: [number, number, number]) {
    let count = 0;
    for (const set of beams) {
      if (set.visible) count += set.write(this.beamData.subarray(count * 8), BEAM_LIMIT - count);
    }
    if (!count) return;
    if (this.drop) {
      for (let i = 0; i < count * 8; i += 8) {
        this.beamData[i + 1] += this.drop;
        this.beamData[i + 3] += this.drop;
      }
    }
    const { gl } = this;
    const u = this.use(this.beam);
    gl.uniform2f(u.u_view, W, H);
    gl.uniform3f(u.u_sig, ...sig);
    gl.bindVertexArray(this.beamArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.beamBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.beamData, 0, count * 8);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.bindVertexArray(null);
  }

  /** Advances the fluid under the pointer. Returns the texture to read, or null when it is off. */
  private stir(dt: number, W: number, H: number): Target | null {
    if (!this.wake || !this.wakeTargets || motion.reduced) return null;
    const pushed = pointer.x !== this.lastPointer.x || pointer.y !== this.lastPointer.y;
    this.awake = pushed || Math.abs(scroll.velocity) > 3 ? WAKE_LASTS : this.awake - dt;
    if (this.awake <= 0) return null;
    const { gl, drop } = this;
    const [from, to] = this.wakeTargets;
    const x = pointer.x / W;
    const y = 1 - (pointer.y + drop) / H;
    const lx = this.lastPointer.x / W;
    const ly = 1 - (this.lastPointer.y + drop) / H;
    const step = Math.max(dt, 1 / 120);
    const gap = Math.hypot(x - lx, y - ly);
    // A pointer that comes back somewhere else has jumped, not dragged.
    // Scaled by elapsed time, so a slow screen gets the same wake as a fast one.
    const frames = Math.min(dt * 60, 4);
    const force = gap > 0.45 ? 0 : 0.052 * frames;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
    gl.viewport(0, 0, to.w, to.h);
    const u = this.use(this.wake);
    gl.uniform1i(u.u_tex, 0);
    gl.uniform2f(u.u_px, 1 / to.w, 1 / to.h);
    gl.uniform2f(u.u_from, lx, ly);
    gl.uniform2f(u.u_to, x, y);
    gl.uniform2f(u.u_push, clamp(((x - lx) / step) * force, -0.6, 0.6), clamp(((y - ly) / step) * force, -0.6, 0.6));
    gl.uniform1f(u.u_aspect, W / H);
    gl.uniform1f(u.u_dt, dt);
    gl.uniform1f(u.u_time, this.time);
    gl.uniform1f(u.u_scrollv, clamp(scroll.velocity / 3000, -1, 1) * 0.022 * frames);
    gl.bindTexture(gl.TEXTURE_2D, from.tex);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.wakeTargets = [to, from];
    this.lastPointer = { x: pointer.x, y: pointer.y };
    return to;
  }

  private copyToFrame() {
    const { gl } = this;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    const u = this.use(this.blit);
    gl.uniform1i(u.u_tex, 0);
    gl.uniform1f(u.u_grain, GRAIN);
    gl.uniform1f(u.u_seed, (this.time * 60) % 61);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND);
  }

  private visiblePanes(H: number, drop: number): VisiblePane[] {
    const out: VisiblePane[] = [];
    for (const pane of panes) {
      if (!pane.visible || pane.opacity <= 0.004) continue;
      const r = pane.el.getBoundingClientRect();
      if (r.bottom + drop < -120 || r.top + drop > H + 40 || !r.width) continue;
      out.push({ pane, r, zoom: r.width / (pane.el.offsetWidth || r.width) });
    }
    return out;
  }

  private shape(u: Uniforms, { pane, r, zoom }: VisiblePane, pad: number) {
    const { gl } = this;
    gl.uniform2f(u.u_center, r.left + r.width / 2, r.top + r.height / 2 + this.drop);
    gl.uniform2f(u.u_half, r.width / 2, r.height / 2);
    gl.uniform2f(u.u_tilt, pane.tiltX, pane.tiltY + pane.warpY);
    gl.uniform1f(u.u_pad, pad);
    const k = zoom * grid.unit;
    gl.uniform4f(u.u_cut, pane.cut[0] * k, pane.cut[1] * k, pane.cut[2] * k, pane.cut[3] * k);
    gl.uniform1f(u.u_alpha, pane.opacity * (1 - (1 - this.arrived) ** 3));
  }

  private drawGlass(list: VisiblePane[], W: number, H: number) {
    const { gl } = this;
    const u = this.use(this.glass);
    gl.uniform1i(u.u_scene, 0);
    gl.uniform2f(u.u_view, W, H);
    gl.uniform2f(u.u_ptr, pointer.sx, pointer.sy + this.drop);
    gl.uniform1f(u.u_drop, this.drop);
    gl.uniform1f(u.u_ior, optics.ior);
    gl.uniform1f(u.u_disp, optics.dispersion);
    gl.uniform1f(u.u_spec, optics.specular);
    gl.uniform1f(u.u_debug, optics.debug ? 1 : 0);
    gl.uniform1f(u.u_scale, this.scale);
    gl.uniform1f(u.u_taps, this.lockedQuality === null ? TIERS[this.tier].taps : 9);
    for (const v of list) {
      const { pane, r, zoom } = v;
      this.shape(u, v, 1);
      gl.uniform1f(u.u_bevel, Math.min(pane.bevel * zoom * grid.unit, r.width / 2, r.height / 2));
      gl.uniform1f(u.u_thick, pane.thickness * grid.unit);
      gl.uniform1f(u.u_frost, optics.frost * pane.frost * grid.unit);
      gl.uniform1f(u.u_body, pane.body);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  destroy() {
    this.stopTick();
    document.documentElement.removeAttribute('data-lite');
    this.resize.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    const { gl } = this;
    this.textures.forEach((t) => {
      gl.deleteTexture(t.tex);
      if (t.plan) gl.deleteTexture(t.plan);
    });
    this.textures.clear();
    for (const t of [this.fieldTarget, this.rawTarget, this.sceneTarget, ...(this.air ? [this.air] : []), ...(this.wakeTargets ?? [])]) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
    gl.deleteVertexArray(this.beamArray);
    gl.deleteVertexArray(this.noArray);
    gl.deleteBuffer(this.beamBuffer);
    for (const p of [this.beam, this.field, this.blit, this.type, this.glass, this.cast, this.scene, this.warp, this.wake, this.photon, this.gather]) if (p) gl.deleteProgram(p.program);
    stageStats.supported = false;
  }
}

export function refreshWords() {
  words.forEach((w) => (w.dirty = true));
}
