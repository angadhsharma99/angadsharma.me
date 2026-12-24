import type { Emit } from '../jvm/flow';
import { bone, metal, sig } from '../engine/theme';

/** Draws the mesh on an ordinary canvas: for the chaos bay's screen, and wherever WebGL is missing. */
export function strokeWith(ctx: CanvasRenderingContext2D): Emit {
  ctx.lineCap = 'butt';
  return (x0, y0, x1, y1, w, a, tone, fade) => {
    const ink = tone < 0 ? metal : tone > 0.5 ? sig : bone;
    if (fade > 0.5) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, ink(0));
      g.addColorStop(1, ink(a));
      ctx.strokeStyle = g;
    } else ctx.strokeStyle = ink(a * (tone < 0 ? 1.4 : 1));
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
}
