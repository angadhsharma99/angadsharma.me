/**
 * Tactile clicks, synthesised on the spot. Off until someone turns them on, and off again on
 * every visit. No AudioContext exists before that first click.
 *
 * A tap on glass is two things: a few milliseconds of broadband contact noise, then a handful
 * of partials that do not line up as a chord. The ratios below are those of a free bar.
 */
export type Cue = 'hover' | 'move' | 'open' | 'close' | 'run';

interface Voice {
  /** Fundamental in Hz. */
  pitch: number;
  /** Peak level, 0–1, before the master gain. */
  level: number;
  /** Seconds for the ring to fall away. */
  ring: number;
  /** Share of contact noise against ring. */
  contact: number;
  /** Start time in seconds. */
  at?: number;
}

const PARTIALS: [ratio: number, gain: number][] = [[1, 1], [2.756, 0.42], [5.404, 0.16]];

export const CUES: Record<Cue, Voice[]> = {
  hover: [{ pitch: 2350, level: 0.10, ring: 0.022, contact: 0.7 }],
  move: [{ pitch: 1850, level: 0.16, ring: 0.028, contact: 0.8 }],
  open: [{ pitch: 1180, level: 0.22, ring: 0.05, contact: 0.8 }, { pitch: 1770, level: 0.17, ring: 0.07, contact: 0.3, at: 0.045 }],
  close: [{ pitch: 1770, level: 0.17, ring: 0.04, contact: 0.6 }, { pitch: 1180, level: 0.18, ring: 0.06, contact: 0.3, at: 0.04 }],
  run: [{ pitch: 1480, level: 0.26, ring: 0.045, contact: 1 }, { pitch: 2220, level: 0.2, ring: 0.11, contact: 0.2, at: 0.055 }],
};

let noise: AudioBuffer | null = null;

function contactNoise(ctx: BaseAudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.012), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.16));
  return noise;
}

/** Schedules one cue. Takes any context, so it can be rendered offline and measured. */
export function strike(ctx: BaseAudioContext, out: AudioNode, cue: Cue, when: number, pan = 0) {
  const side = ctx.createStereoPanner();
  side.pan.value = pan;
  side.connect(out);
  const human = 1 + (Math.random() - 0.5) * 0.05; // no two taps are quite the same
  let last = when;
  for (const v of CUES[cue]) {
    const t = when + (v.at ?? 0);
    for (const [ratio, gain] of PARTIALS) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      const ring = v.ring / Math.sqrt(ratio);
      osc.frequency.value = v.pitch * ratio * human;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(v.level * gain, t + 0.0012);
      amp.gain.setTargetAtTime(0, t + 0.0012, ring / 4);
      osc.connect(amp).connect(side);
      osc.start(t);
      osc.stop(t + ring * 2.5 + 0.01);
      last = Math.max(last, t + ring * 2.5 + 0.01);
    }
    const tap = ctx.createBufferSource();
    const band = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    tap.buffer = contactNoise(ctx);
    band.type = 'bandpass';
    band.frequency.value = v.pitch * 2.1;
    band.Q.value = 0.8;
    amp.gain.value = v.level * v.contact;
    tap.connect(band).connect(amp).connect(side);
    tap.start(t);
  }
  return last;
}

let context: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = false;
let lastAt = 0;
const listeners = new Set<() => void>();

export const isSoundOn = () => enabled;
export const subscribeSound = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** Must be called from a click or key press the first time, or browsers keep the context asleep. */
export function setSound(on: boolean) {
  enabled = on;
  if (on) {
    if (!context) {
      context = new AudioContext({ latencyHint: 'interactive' });
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    }
    void context.resume().then(() => play('run'));
  } else {
    void context?.suspend();
  }
  listeners.forEach((fn) => fn());
}

export function play(cue: Cue, x?: number) {
  if (!enabled || !context || !master || context.state !== 'running') return;
  const now = performance.now();
  // Sweeping along the rail should patter, not buzz.
  if (cue === 'hover' && now - lastAt < 55) return;
  lastAt = now;
  const pan = x === undefined ? 0 : (x / window.innerWidth - 0.5) * 0.7;
  strike(context, master, cue, context.currentTime + 0.002, pan);
}

const TARGETS = 'button, a[href], [role=option], [role=button], input[type=range]';

/** One listener for every control on the page. Touch has no hover, so it stays silent. */
export function startSound(): () => void {
  let over: Element | null = null;
  let x = -1;
  let y = -1;
  const track = (e: PointerEvent) => {
    x = e.clientX;
    y = e.clientY;
  };
  const enter = (e: PointerEvent) => {
    const hit = (e.target as Element).closest?.(TARGETS) ?? null;
    // Scrolling, or a menu opening, can slide a control under a pointer that never moved.
    const still = e.clientX === x && e.clientY === y;
    track(e);
    if (still) {
      over = hit;
      return;
    }
    if (hit === over) return;
    over = hit;
    if (hit && e.pointerType !== 'touch') play('hover', e.clientX);
  };
  const visibility = () => {
    if (!context || !enabled) return;
    void (document.hidden ? context.suspend() : context.resume());
  };
  document.addEventListener('pointerover', enter, { passive: true });
  document.addEventListener('pointermove', track, { passive: true });
  document.addEventListener('visibilitychange', visibility);
  return () => {
    document.removeEventListener('pointerover', enter);
    document.removeEventListener('pointermove', track);
    document.removeEventListener('visibilitychange', visibility);
    void context?.close();
    context = null;
    master = null;
    enabled = false;
  };
}
