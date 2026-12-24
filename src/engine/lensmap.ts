import { clamp } from './spring';
import { facetShift, peakShift } from './snell';

/** Corner cuts in px: top left, top right, bottom right, bottom left. */
export type Cut = readonly [number, number, number, number];

function paint(width: number, height: number, bend: (px: number, py: number, hw: number, hh: number) => [number, number]): string {
  const w = Math.max(2, Math.round(width));
  const h = Math.max(2, Math.round(height));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const image = ctx.createImageData(w, h);
  const { data } = image;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [bx, by] = bend(x + 0.5 - w / 2, y + 0.5 - h / 2, w / 2, h / 2);
      const i = (y * w + x) * 4;
      data[i] = 128 + clamp(bx, -1, 1) * 127;
      data[i + 1] = 128 + clamp(by, -1, 1) * 127;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

function facet(px: number, py: number, hw: number, hh: number, cut: Cut): { nx: number; ny: number; depth: number } {
  const qx = Math.abs(px) - hw;
  const qy = Math.abs(py) - hh;
  const sx = px < 0 ? -1 : 1;
  const sy = py < 0 ? -1 : 1;
  const c = cut[py < 0 ? (px < 0 ? 0 : 1) : px < 0 ? 3 : 2];
  const diagonal = c > 0 ? (qx + qy + c) * Math.SQRT1_2 : -Infinity;
  const straight = Math.max(qx, qy);
  if (diagonal > straight) return { nx: sx * Math.SQRT1_2, ny: sy * Math.SQRT1_2, depth: -diagonal };
  return qx > qy ? { nx: sx, ny: 0, depth: -straight } : { nx: 0, ny: sy, depth: -straight };
}

/**
 * Displacement map for feDisplacementMap: red bends x, green bends y, 128 is neutral.
 * Used by surfaces that float over live HTML (frame, dossier, command line), which the WebGL
 * stage cannot see. The facets are the shader's own, scaled to their peak.
 */
export function slabMap(width: number, height: number, cut: Cut, bevel: number, thickness: number): string {
  const peak = peakShift(bevel, thickness, 1.52);
  return paint(width, height, (px, py, hw, hh) => {
    const { nx, ny, depth } = facet(px, py, hw, hh, cut);
    const amount = facetShift(clamp(1 - depth / bevel), bevel, thickness, 1.52) / peak;
    return [-nx * amount, -ny * amount];
  });
}

/** The inspection lens under the reticle: a table that magnifies, and a hard facet all round. */
export function inspectionMap(size: number, cut: Cut, bevel: number, zoom: number): { url: string; scale: number } {
  const half = size / 2;
  const reach = half * (1 - 1 / zoom);
  const url = paint(size, size, (px, py, hw, hh) => {
    const { nx, ny, depth } = facet(px, py, hw, hh, cut);
    if (depth < bevel) return [-nx * 0.95, -ny * 0.95];
    return [(px * (1 / zoom - 1)) / reach, (py * (1 / zoom - 1)) / reach];
  });
  return { url, scale: reach * 2 };
}

/** Only Chromium runs SVG filters inside backdrop-filter. Others get plain smoked glass. */
export const canRefractBackdrop =
  /Chrome\//.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'url(#x)');
