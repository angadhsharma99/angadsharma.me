import type { Viz } from '../ui/VizCanvas';
import { bone, INK, metal, sig } from '../engine/theme';
import { clamp } from '../engine/spring';
import { compact, config, MODEL, ms, stats } from '../jvm/service';

interface Part { label: string; short: string; ms: number }
const HIT: Part[] = [{ label: 'GET key', short: 'GET', ms: MODEL.cacheMs }];
const SQL: Part[] = [
  { label: 'BEGIN', short: '', ms: 0.12 },
  { label: 'Index scan', short: 'Index scan', ms: 1.1 },
  { label: 'COMMIT', short: 'COMMIT', ms: 0.38 },
];
/** One model millisecond takes this long on screen. */
const SLOW = 1.05;
const AXIS = 2.6;

/** Two ways to read one invoice, on the same clock: from Redis, and from the database. */
export function createPersistence(): Viz {
  let run = 0;
  return {
    frame(ctx, w, h, _t, dt) {
      run += dt / SLOW;
      const small = w < 430;
      const X = (v: number) => (Math.min(v, AXIS) / AXIS) * w;
      const wait = stats.poolWaiting > 200;
      const miss: Part[] = [
        ...(config.cache ? [{ label: 'GET, miss', short: 'Miss', ms: MODEL.cacheMs }] : []),
        { label: 'Borrow', short: '', ms: wait ? 0.6 : 0.12 },
        ...SQL,
        ...(config.cache ? [{ label: 'SET key', short: '', ms: 0.3 }] : []),
      ];
      const total = miss.reduce((a, p) => a + p.ms, 0);
      if (run > total + 0.75) run = 0;
      const barH = clamp(h * 0.105, 22, 34);
      const y1 = 40;
      const y2 = y1 + barH + 62;
      ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 1;

      // The clock both lanes share.
      const end = y2 + barH + 10;
      ctx.font = `condensed 450 12px ${INK.mono}`;
      for (let v = 0; v <= AXIS; v += 0.5) {
        ctx.fillStyle = INK.faint;
        ctx.fillRect(Math.min(w - 1, Math.round(X(v))), y1 - 8, 1, end - y1 + 8);
        ctx.fillStyle = INK.mute;
        ctx.textAlign = v === 0 ? 'left' : v === 2.5 ? 'right' : 'center';
        if (!small || v % 1 === 0) ctx.fillText(v === 0 ? '0' : `${v} ms`, v === 2.5 ? w : X(v), end + 16);
      }

      const lane = (y: number, title: string, parts: Part[], off: boolean, cost: string) => {
        ctx.textAlign = 'left';
        ctx.font = `condensed 550 12.5px ${INK.mono}`;
        ctx.fillStyle = off ? INK.mute : INK.bone;
        ctx.fillText(title, 0, y - 13);
        let from = 0;
        for (const p of parts) {
          const x = X(from);
          const full = X(from + p.ms) - x;
          const blocked = p.label === 'Borrow' && wait;
          ctx.strokeStyle = metal(off ? 0.25 : 0.5);
          ctx.strokeRect(x + 0.5, y + 0.5, full - 1, barH - 1);
          const f = off ? 0 : clamp((run - from) / p.ms);
          if (f > 0) {
            ctx.fillStyle = blocked ? INK.sig : p.label === 'Index scan' ? bone(0.92) : bone(0.62);
            ctx.fillRect(x, y, full * f, barH);
          }
          const name = small ? p.short : p.label;
          ctx.font = `condensed 500 12px ${INK.mono}`;
          if (name && ctx.measureText(name).width < full - 8) {
            // The label turns dark exactly where the bar has passed under it.
            for (const [from, to, ink] of [[0, full * f, INK.void], [full * f, full, off ? INK.mute : INK.bone]] as const) {
              ctx.save();
              ctx.beginPath();
              ctx.rect(x + from, y, to - from, barH);
              ctx.clip();
              ctx.fillStyle = ink;
              ctx.fillText(name, x + 7, y + barH / 2 + 4);
              ctx.restore();
            }
          }
          from += p.ms;
        }
        const finished = !off && run >= from;
        ctx.font = `condensed 550 13px ${INK.mono}`;
        ctx.fillStyle = off ? INK.mute : finished ? INK.sig : INK.mute;
        const x = X(from) + 10;
        const text = off ? 'bypassed' : finished ? cost : '';
        const room = w - x;
        ctx.textAlign = room < ctx.measureText(text).width ? 'right' : 'left';
        ctx.fillText(text, room < ctx.measureText(text).width ? w : x, room < ctx.measureText(text).width ? y - 13 : y + barH / 2 + 5);
      };
      lane(y1, 'Cache hit', HIT, !config.cache, ms(MODEL.cacheMs));
      lane(y2, wait ? 'Database, queueing for a connection' : config.cache ? 'Cache miss, then the database' : 'Straight to the database', miss, false, wait ? ms(stats.readMs) : ms(total));

      // The pool: forty connections, and the line for them.
      const py = end + 62;
      ctx.textAlign = 'left';
      ctx.font = `condensed 500 12.5px ${INK.mono}`;
      ctx.fillStyle = INK.mute;
      ctx.fillText('HikariPool-1', 0, py - 10);
      const per = 20;
      const cell = Math.min(22, (w + 3) / per - 3);
      const busy = Math.round(stats.poolActive);
      const full = busy >= MODEL.pool - 1;
      for (let i = 0; i < MODEL.pool; i++) {
        const x = (i % per) * (cell + 3);
        const y = py + Math.floor(i / per) * (cell + 3);
        if (i < busy) { ctx.fillStyle = full ? INK.sig : bone(0.85); ctx.fillRect(x, y, cell, cell); }
        else { ctx.strokeStyle = metal(0.4); ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1); }
      }
      const ry = py + Math.ceil(MODEL.pool / per) * (cell + 3) + 16;
      ctx.fillStyle = full ? INK.sig : INK.mute;
      if (ry < h) ctx.fillText(full ? `${busy} busy, ${compact(stats.poolWaiting)} waiting` : `${busy} busy, ${MODEL.pool - busy} free`, 0, ry);
      ctx.fillStyle = sig(1);
    },
  };
}
