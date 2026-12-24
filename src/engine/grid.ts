import { onResize } from './ticker';

/**
 * The drafting grid. The shader draws it and CSS lays out on it, so both take their numbers here.
 */
export const grid = {
  gutter: 80, column: 100, row: 200, cols: 12, frame: true,
  /** Real pixels to one design pixel. 1 up to a 1920px screen, 2 on a 4K television. */
  unit: 1,
  /** Which way the service mesh runs. */
  mesh: 'wide' as 'wide' | 'tall',
};

/** The widest the content gets, in design pixels. The light and the big type still run edge to edge. */
const SHEET = 1712;

/** The narrow layout: a menu in place of the full frame. Matches the media query in styles.css. */
export const isFramed = () => (document.documentElement.clientWidth || window.innerWidth) > 1020;

export function measureGrid() {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const w = root.clientWidth || window.innerWidth;
  const h = window.innerHeight;
  const notch = Math.max(parseFloat(css.getPropertyValue('--sal')) || 0, parseFloat(css.getPropertyValue('--sar')) || 0);
  grid.unit = parseFloat(css.fontSize) / 16 || 1;
  grid.cols = w > 1020 ? 12 : w > 640 ? 6 : 4;
  grid.frame = w > 1020;
  grid.mesh = w > 1020 || (w >= 680 && h <= 560) ? 'wide' : 'tall';
  const edge = w > 1020 ? Math.min(104 * grid.unit, Math.max(56, w * 0.052)) : w > 640 ? 32 : w > 340 ? 16 : 12;
  grid.gutter = Math.round(Math.max(edge, (w - SHEET * grid.unit) / 2, notch ? notch + 10 : 0));
  grid.column = (w - grid.gutter * 2) / grid.cols;
  grid.row = grid.column * (grid.cols === 12 ? 2 : 1.5);
  // On a phone styles.css already says the same. Writing it again would restyle every element.
  if (w <= 1020 && w === window.innerWidth && !notch && grid.unit === 1) {
    root.style.removeProperty('--gutter');
    root.style.removeProperty('--col');
  } else {
    root.style.setProperty('--gutter', `${grid.gutter}px`);
    root.style.setProperty('--col', `${grid.column}px`);
  }
  root.dataset.mesh = grid.mesh;
}

export function startGrid(): () => void {
  measureGrid();
  const ro = onResize(measureGrid);
  ro.observe(document.documentElement);
  // Turning a phone, or folding one, can change the height alone.
  window.addEventListener('resize', measureGrid);
  return () => {
    ro.disconnect();
    window.removeEventListener('resize', measureGrid);
  };
}
