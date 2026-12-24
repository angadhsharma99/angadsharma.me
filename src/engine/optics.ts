/**
 * The site's optical constants. The Lab sliders write here, and the WebGL stage and
 * the SVG lens filters read from here every frame.
 */
export interface Optics {
  /** Index of refraction of every pane of glass on the page. */
  ior: number;
  /** Spread between the red, green and blue indices. */
  dispersion: number;
  /** Frost blur radius in CSS pixels. */
  frost: number;
  /** Multiplier on every specular highlight. */
  specular: number;
  /** Multiplier on light-field time. */
  flow: number;
  /** Ambient light level, set from the bottom rail. */
  ambient: number;
  /** Shows surface normals in place of the refracted image. */
  debug: boolean;
}

export const OPTICS_DEFAULTS: Optics = {
  ior: 1.52,
  dispersion: 0.6,
  frost: 7,
  specular: 1,
  flow: 1,
  ambient: 1,
  debug: false,
};

export const optics: Optics = { ...OPTICS_DEFAULTS };

const listeners = new Set<() => void>();
let snapshot: Optics = { ...optics };

export function setOptics(patch: Partial<Optics>) {
  Object.assign(optics, patch);
  snapshot = { ...optics };
  document.documentElement.toggleAttribute('data-debug', optics.debug);
  listeners.forEach((fn) => fn());
}

export const subscribeOptics = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const getOptics = () => snapshot;
