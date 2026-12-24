import type { Viz } from '../ui/VizCanvas';
import { bone, chamferPath, INK, metal, sig } from '../engine/theme';
import { clamp } from '../engine/spring';
import { drawFlow, heat, LAYOUT, watchFlow, type NodeId } from '../jvm/flow';
import { APPS, breaker, config, history, MODEL, ms, SAMPLES, stats, topic } from '../jvm/service';
import { strokeWith } from './flow2d';

const NAMES: Record<NodeId, string> = { in: 'Clients', gw: 'Gateway', sec: 'Limiter', a: APPS[0], b: APPS[1], c: APPS[2], redis: 'Redis', hikari: 'HikariCP', kafka: 'Kafka', primary: 'Primary DB', replica: 'Replica DB', consumers: 'Consumers' };
/** The narrowest phones have no room for the full ones. */
const SHORT: Partial<Record<NodeId, string>> = { a: 'App 1', b: 'App 2', c: 'App 3', primary: 'Primary', replica: 'Replica' };

/** The same mesh as the one at the top of the page, on the bay's own screen. */
export function createBayMesh(): Viz {
  return {
    frame(ctx, w, h, t) {
      const tall = w < 430;
      const r = { left: 6, top: 8, width: w - 12, height: h - 16 };
      const shape = tall ? 'tall' : 'wide';
      drawFlow(shape, r, strokeWith(ctx), 1.5);
      const nameOf = (id: NodeId) => (tall && w < 300 ? SHORT[id] : undefined) ?? NAMES[id];
      const pad = tall ? 12 : clamp(w * 0.027, 4, 18);
      const least = tall ? Math.min(92, w * 0.28) : Math.min(76, w * 0.125);
      const bh = tall ? 30 : 28;
      ctx.font = `condensed 550 12px ${INK.mono}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const id of Object.keys(NAMES) as NodeId[]) {
        const [x, y] = LAYOUT[shape][id];
        const bw = Math.max(least, ctx.measureText(nameOf(id)).width + pad);
        const cx = clamp(r.left + x * r.width, bw / 2 + 1, w - bw / 2 - 1);
        const cy = clamp(r.top + y * r.height, bh / 2 + 1, h - bh / 2 - 1);
        const out = id === 'b' && breaker.state === 'OPEN';
        const sick = (id === 'b' && config.fault) || (id === 'redis' && !config.cache) || (id === 'consumers' && topic.alive.includes(false)) || (id === 'sec' && stats.shed > 500) || (id === 'hikari' && stats.poolActive > MODEL.pool * 0.95);
        chamferPath(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 7);
        ctx.fillStyle = '#0b0b0d';
        ctx.fill();
        ctx.fillStyle = sick || out ? sig(0.12) : bone(heat[id] * 0.16);
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.setLineDash(out ? [3, 3] : []);
        ctx.strokeStyle = sick || out ? sig(0.75 + Math.sin(t * 6) * 0.25) : metal(0.55 + heat[id] * 0.45);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = sick || out ? INK.sig : INK.bone;
        ctx.fillText(nameOf(id), cx, cy + 1);
      }
      ctx.textBaseline = 'alphabetic';
    },
  };
}
export { watchFlow };

/** The breaker's sliding window: its last hundred calls. */
export function createWindow(): Viz {
  return {
    frame(ctx, w, h) {
      const cols = w > 380 ? 25 : 20;
      const rows = Math.ceil(MODEL.window / cols);
      const c = Math.min((w + 2) / cols, h / rows);
      const closed = breaker.state === 'CLOSED';
      ctx.lineWidth = 1;
      for (let i = 0; i < MODEL.window; i++) {
        const v = breaker.window[(breaker.head + i) % MODEL.window];
        const x = (i % cols) * c;
        const y = Math.floor(i / cols) * c;
        const s = c - 3;
        if (v === 1) { ctx.fillStyle = sig(closed ? 1 : 0.4); ctx.fillRect(x, y, s, s); }
        else if (v === 0) { ctx.fillStyle = bone(closed ? 0.62 : 0.2); ctx.fillRect(x, y, s, s); }
        else { ctx.strokeStyle = metal(0.45); ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1); }
      }
      if (breaker.state === 'HALF_OPEN') {
        // The trial calls that decide whether it closes.
        ctx.fillStyle = 'rgba(6,6,7,.82)';
        ctx.fillRect(0, 0, cols * c, rows * c);
        const s = Math.min(26, w / 13);
        for (let i = 0; i < MODEL.probes; i++) {
          const x = i * (s + 5);
          const y = (rows * c - s) / 2;
          const p = breaker.probes[i];
          if (p === undefined) { ctx.strokeStyle = metal(0.8); ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1); }
          else { ctx.fillStyle = p ? INK.bone : INK.sig; ctx.fillRect(x, y, s, s); }
        }
      }
    },
  };
}

/** p99 and heap over the last 24 seconds, shaded while the breaker is not closed. */
export function createScope(): Viz {
  const strip = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, name: string, value: string, data: Float32Array, scale: (v: number) => number, ink: string) => {
    ctx.fillStyle = INK.mute;
    ctx.textAlign = 'left';
    ctx.fillText(name, x, y + 11);
    ctx.fillStyle = ink;
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w, y + 11);
    const top = y + 20;
    const ch = h - 22;
    for (let i = 0; i < SAMPLES; i++) {
      if (history.open[(history.head + 1 + i) % SAMPLES]) { ctx.fillStyle = sig(0.13); ctx.fillRect(x + (i / SAMPLES) * w, top, w / SAMPLES + 0.7, ch); }
    }
    ctx.strokeStyle = INK.faint;
    ctx.strokeRect(x + 0.5, top + 0.5, w - 1, ch - 1);
    ctx.beginPath();
    for (let i = 0; i < SAMPLES; i++) ctx.lineTo(x + (i / (SAMPLES - 1)) * w, top + 2 + (ch - 4) * (1 - clamp(scale(data[(history.head + 1 + i) % SAMPLES]))));
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.lineWidth = 1;
  };
  return {
    frame(ctx, w, h) {
      ctx.font = `condensed 500 12.5px ${INK.mono}`;
      const half = (h - 14) / 2;
      strip(ctx, 0, 0, w, half, 'p99 latency, log scale', ms(stats.p99), history.p99, (v) => Math.log10(Math.max(1, v)) / 3.05, INK.sig);
      strip(ctx, 0, half + 14, w, half, `JVM heap, ${APPS[0]}`, `${(stats.heap / 1024).toFixed(1)} of 4 GB`, history.heap, (v) => v / MODEL.heapMb, INK.bone);
    },
  };
}
