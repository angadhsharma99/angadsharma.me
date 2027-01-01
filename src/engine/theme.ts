/** One signal colour against bone, gunmetal and carbon. Shader, canvases and CSS all read it here. */
export const SIGNALS = {
  red: { label: 'Red', hex: '#FF2A22', rgb: [255, 42, 34] },
  lime: { label: 'Lime', hex: '#D4FF00', rgb: [212, 255, 0] },
} as const;
export type SignalId = keyof typeof SIGNALS;

const KEY = 'career-os:signal';
const listeners = new Set<() => void>();
let current: SignalId = 'red';
try {
  if (localStorage.getItem(KEY) === 'lime') current = 'lime';
} catch {
  // Storage can be blocked. The default is fine.
}

const alpha = (a: number) => Math.max(0, Math.min(1, a)).toFixed(3);
export const sig = (a = 1) => `rgba(${SIGNALS[current].rgb.join(',')},${alpha(a)})`;
export const bone = (a = 1) => `rgba(242,240,234,${alpha(a)})`;
/** What a label or a box stands on, inside a drawing. */
export const pane = (a = 1) => `rgba(8,8,10,${alpha(a)})`;
export const metal = (a = 1) => `rgba(142,145,154,${alpha(a)})`;

/** Canvas palette. Getters, so a change of signal reaches every drawing on its next frame. */
export const INK = {
  get bone() { return bone(); },
  get metal() { return metal(); },
  get sig() { return sig(); },
  mute: '#a4a6ac',
  soft: '#b9b8b4',
  line: 'rgba(242,240,234,.20)',
  faint: 'rgba(242,240,234,.08)',
  void: '#070708',
  mono: '"Archivo Variable", "Helvetica Neue", Arial, sans-serif',
  text: '"Archivo Variable", "Helvetica Neue", Arial, sans-serif',
  display: '"Big Shoulders Display Variable", Impact, sans-serif',
};

/** Square pixel, the only dot this site draws. Leaves its path in place so it can be stroked. */
export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const s = r * 0.9;
  ctx.beginPath();
  ctx.rect(x - s, y - s, s * 2, s * 2);
  ctx.fill();
}

/** Square with two corners cut at 45°. */
export function chamferPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.closePath();
}

export const getSignal = () => current;
export const signalRgb = () => SIGNALS[current].rgb;
export const subscribeSignal = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export function setSignal(id: SignalId) {
  current = id;
  // Every element inherits this one, so it is only written when it really changes.
  const { style } = document.documentElement;
  if ((style.getPropertyValue('--sig') || SIGNALS.red.hex) !== SIGNALS[id].hex) style.setProperty('--sig', SIGNALS[id].hex);
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Not remembered next time, which is harmless.
  }
  listeners.forEach((fn) => fn());
}
