import type { Viz } from '../ui/VizCanvas';
import { bone, INK, metal, sig } from '../engine/theme';
import { clamp, lerp } from '../engine/spring';
import { collection, config, history, MODEL, ms, SAMPLES, stats } from '../jvm/service';

const CELL_MB = 16;
const ROWS = 8;
const COLS = { eden: MODEL.edenMb / CELL_MB / ROWS, survivor: MODEL.survivorMb / CELL_MB / ROWS, old: MODEL.oldMb / CELL_MB / ROWS };
const ALL = COLS.eden + COLS.survivor + COLS.old;

interface Mover { x0: number; y0: number; x1: number; y1: number; t: number }

/** A 4 GB heap as 256 regions, filling and being collected, over the last 24 seconds of its history. */
export function createHeap(): Viz {
  const movers: Mover[] = [];
  let seen = stats.gcCount;
  return {
    frame(ctx, w, h, t, dt) {
      const gap = w < 480 ? 8 : 16;
      const cell = Math.min((w - gap * 2) / ALL, (h * 0.52) / ROWS);
      const inset = Math.max(1, cell * 0.11);
      const top = 24;
      const x = { eden: 0, survivor: COLS.eden * cell + gap, old: (COLS.eden + COLS.survivor) * cell + gap * 2 };
      const box = (left: number, i: number, ink: string, stroke = false) => {
        const cx = left + Math.floor(i / ROWS) * cell + inset;
        const cy = top + (i % ROWS) * cell + inset;
        const s = cell - inset * 2;
        if (stroke) { ctx.strokeStyle = ink; ctx.strokeRect(cx + 0.5, cy + 0.5, s - 1, s - 1); }
        else { ctx.fillStyle = ink; ctx.fillRect(cx, cy, s, s); }
      };
      ctx.lineWidth = 1;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.font = `condensed 500 12.5px ${INK.mono}`;
      ctx.fillStyle = INK.mute;
      ctx.fillText('Eden', x.eden + inset, 13);
      ctx.fillText(w < 480 ? 'Surv.' : 'Survivor', x.survivor + inset - (w < 480 ? 6 : 0), 13);
      ctx.fillText('Old', x.old + inset + (w < 480 ? 14 : 24), 13);

      // Eden fills left to right. A collection sweeps the same way and leaves it empty.
      const sweeping = collection.wave < 1;
      const front = collection.wave * COLS.eden * cell;
      const used = stats.eden / CELL_MB;
      const was = collection.from / CELL_MB;
      for (let i = 0; i < COLS.eden * ROWS; i++) {
        const cx = Math.floor(i / ROWS) * cell;
        const fill = sweeping && cx > front ? was : used;
        const a = clamp(fill - i);
        box(x.eden, i, metal(0.2), true);
        if (a > 0) box(x.eden, i, bone(0.2 + 0.62 * a));
      }
      for (let i = 0; i < COLS.survivor * ROWS; i++) {
        const a = clamp(stats.survivor / CELL_MB - i);
        box(x.survivor, i, metal(0.2), true);
        if (a > 0) box(x.survivor, i, sig(0.25 + 0.6 * a));
      }
      for (let i = 0; i < COLS.old * ROWS; i++) {
        const a = clamp(stats.old / CELL_MB - i);
        box(x.old, i, metal(0.2), true);
        if (a > 0) box(x.old, i, metal(0.22 + 0.4 * a));
        // Concurrent marking walks the old generation while the application keeps running.
        if (collection.marking && a > 0 && (Math.floor(t * 40) - i) % 37 === 0) box(x.old, i, sig(0.8));
      }
      if (sweeping) {
        ctx.fillStyle = sig(0.9);
        ctx.fillRect(x.eden + front, top - 4, 2, ROWS * cell + 8);
        const glow = ctx.createLinearGradient(front - cell * 2.4, 0, front, 0);
        glow.addColorStop(0, sig(0));
        glow.addColorStop(1, sig(0.24));
        ctx.fillStyle = glow;
        ctx.fillRect(Math.max(0, front - cell * 2.4), top, Math.min(front, cell * 2.4), ROWS * cell);
      }

      // What survives moves on: a few to Survivor, fewer to Old.
      if (stats.gcCount !== seen) {
        seen = stats.gcCount;
        const at = (left: number, cols: number): [number, number] => [left + Math.random() * cols * cell, top + Math.random() * ROWS * cell];
        const push = (a: [number, number], b: [number, number]) => movers.length < 60 && movers.push({ x0: a[0], y0: a[1], x1: b[0], y1: b[1], t: -Math.random() * 0.5 });
        for (let i = 0; i < 4 + stats.survivor / 22; i++) push(at(x.eden, COLS.eden), at(x.survivor, COLS.survivor));
        for (let i = 0; i < 1 + collection.promoted / 24; i++) push(at(x.survivor, COLS.survivor), at(x.old, Math.max(2, stats.old / CELL_MB / ROWS)));
      }
      for (let i = movers.length - 1; i >= 0; i--) {
        const m = movers[i];
        m.t += dt * 1.9;
        if (m.t >= 1) { movers.splice(i, 1); continue; }
        if (m.t < 0) continue;
        const e = 1 - Math.pow(1 - m.t, 3);
        ctx.fillStyle = sig(1 - m.t * 0.5);
        const s = Math.max(3, cell * 0.3);
        ctx.fillRect(lerp(m.x0, m.x1, e) - s / 2, lerp(m.y0, m.y1, e) - s / 2, s, s);
      }

      // Heap over time, with the pauses under it and p99 across it.
      const y0 = top + ROWS * cell + 34;
      const ch = h - y0 - 24;
      if (ch < 40) return;
      const right = w - (w < 480 ? 58 : 84);
      const X = (i: number) => (i / (SAMPLES - 1)) * right;
      const at = (i: number) => (history.head + 1 + i) % SAMPLES;
      ctx.strokeStyle = INK.faint;
      ctx.beginPath();
      for (const k of [0, 0.5, 1]) { const y = Math.round(y0 + ch * k) + 0.5; ctx.moveTo(0, y); ctx.lineTo(right, y); }
      ctx.stroke();
      for (let i = 0; i < SAMPLES; i++) if (history.open[at(i)]) { ctx.fillStyle = sig(0.09); ctx.fillRect(X(i), y0, right / SAMPLES + 0.6, ch); }
      const H = (v: number) => y0 + ch * (1 - v / MODEL.heapMb);
      ctx.beginPath();
      for (let i = 0; i < SAMPLES; i++) ctx.lineTo(X(i), H(history.heap[at(i)]));
      ctx.strokeStyle = bone(0.95);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.lineTo(right, y0 + ch); ctx.lineTo(0, y0 + ch); ctx.closePath();
      const under = ctx.createLinearGradient(0, y0, 0, y0 + ch);
      under.addColorStop(0, bone(0.16)); under.addColorStop(1, bone(0));
      ctx.fillStyle = under;
      ctx.fill();
      for (let i = 0; i < SAMPLES; i++) {
        const p = history.pause[at(i)];
        if (p > 0) { ctx.fillStyle = INK.sig; const bar = config.gc === 'ZGC' && p < 1 ? 2 : clamp(p / 12) * ch * 0.34 + 2; ctx.fillRect(X(i) - 1, y0 + ch - bar, 2, bar); }
      }
      // p99 on a log scale from 1 ms to 1 s.
      const L = (v: number) => y0 + ch * (1 - clamp(Math.log10(Math.max(1, v)) / 3));
      ctx.beginPath();
      for (let i = 0; i < SAMPLES; i++) ctx.lineTo(X(i), L(history.p99[at(i)]));
      ctx.strokeStyle = metal(0.95);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = `condensed 500 12px ${INK.mono}`;
      const a = H(stats.heap);
      let b = L(stats.p99);
      if (Math.abs(a - b) < 15) b = a + (b >= a ? 15 : -15);
      ctx.fillStyle = INK.bone;
      ctx.fillText(w < 480 ? 'heap' : `${(stats.heap / 1024).toFixed(1)} GB`, right + 8, clamp(a + 4, y0 + 6, y0 + ch));
      ctx.fillStyle = INK.mute;
      ctx.fillText(w < 480 ? 'p99' : `p99 ${ms(stats.p99)}`, right + 8, clamp(b + 4, y0 + 6, y0 + ch));
      ctx.fillText('24 s ago', 0, h - 4);
      ctx.textAlign = 'right';
      ctx.fillText('now', right, h - 4);
    },
  };
}
