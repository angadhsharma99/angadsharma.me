import type { Viz } from '../ui/VizCanvas';
import { INK, metal, dot } from '../engine/theme';
import { FRAME_SAMPLES, frameState, frameTimes } from '../engine/ticker';

/** The page's own frame times, live. */
export const createFrames = (): Viz => ({
  frame(ctx, w, h) {
    const top = 4, bottom = h - 2;
    const Y = (ms: number) => bottom - Math.min(1, ms / 34) * (bottom - top);
    ctx.strokeStyle = INK.line; ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.moveTo(0, Y(16.7)); ctx.lineTo(w, Y(16.7)); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath();
    let px = 0, py = Y(frameTimes[frameState.head]);
    ctx.moveTo(px, py);
    for (let i = 1; i < FRAME_SAMPLES; i++) {
      const v = frameTimes[(frameState.head + i) % FRAME_SAMPLES];
      const x = (i / (FRAME_SAMPLES - 1)) * w, y = Y(v);
      ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      px = x; py = y;
    }
    ctx.lineTo(w, py);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, metal(0.1)); g.addColorStop(0.7, INK.metal); g.addColorStop(1, INK.bone);
    ctx.strokeStyle = g; ctx.lineWidth = 1.75; ctx.stroke();
    ctx.fillStyle = INK.bone; dot(ctx, w - 3, py, 2.6);
  },
});
