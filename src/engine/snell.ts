/**
 * The shader's slab, in TypeScript, so the SVG glass bends light by the same law.
 * `x` runs from 0 on the flat table to 1 at the outer edge. Returns the sideways shift in px.
 */
const lean = (x: number) => (x <= 0 ? 0 : x > 0.84 ? 2.1 : 0.95);

export function facetShift(x: number, bevel: number, thickness: number, ior: number): number {
  const slope = lean(x);
  if (!slope || ior <= 1) return 0;
  const height = bevel * (1 - x) * 0.95;
  const incidence = Math.atan(slope);
  const inside = incidence - Math.asin(Math.sin(incidence) / ior);
  const leaving = Math.min(Math.sin(inside) * ior, 0.965);
  return (
    Math.tan(inside) * (height + thickness * 0.42) +
    (leaving / Math.sqrt(1 - leaving * leaving)) * thickness * 0.4
  );
}

/** Largest shift anywhere on the facets. */
export function peakShift(bevel: number, thickness: number, ior: number): number {
  let peak = 0;
  for (let i = 1; i <= 64; i++) peak = Math.max(peak, facetShift(i / 64, bevel, thickness, ior));
  return peak;
}
