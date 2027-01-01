import { motion } from './ticker';

export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export const SPRINGS = {
  /** Keys and markers: quick, one small overshoot. */
  snappy: { stiffness: 764, damping: 35.1, mass: 1 },
  /** Slab tilt: heavier glass. */
  glass: { stiffness: 309, damping: 27, mass: 1.1 },
  /** The loupe on the request trace: slow and dense. */
  loupe: { stiffness: 164, damping: 17.6, mass: 1.2 },
} satisfies Record<string, SpringConfig>;

/** Damped harmonic oscillator: m·a = −k·(x − target) − c·v, integrated semi-implicitly. */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  constructor(
    initial: number,
    private config: SpringConfig = SPRINGS.glass,
  ) {
    this.value = initial;
    this.target = initial;
  }

  /** Advances the spring and returns true while it is still moving. */
  step(dt: number): boolean {
    if (motion.reduced) {
      const jumped = this.value !== this.target;
      this.set(this.target);
      return jumped;
    }
    const { stiffness, damping, mass } = this.config;
    // Fixed sub-steps keep stiff springs stable when a frame runs long.
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const force = -stiffness * (this.value - this.target) - damping * this.velocity;
      this.velocity += (force / mass) * h;
      this.value += this.velocity * h;
    }
    if (Math.abs(this.velocity) < 0.002 && Math.abs(this.value - this.target) < 0.002) {
      this.set(this.target);
      return false;
    }
    return true;
  }

  set(value: number) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }
}

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
