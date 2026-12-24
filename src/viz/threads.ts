import type { Viz } from '../ui/VizCanvas';
import { bone, INK, metal, sig } from '../engine/theme';
import { clamp } from '../engine/spring';
import { config } from '../jvm/service';

/** Seconds on screen. The simulated service is about a hundred times quicker. */
const CPU = 0.09;
const IO = 0.62;
/** How much history each lane shows. */
const SPAN = 4;

interface Task { phase: 0 | 1 | 2; left: number }
interface Segment { from: number; to: number; io: boolean }
interface Lane { task: Task | null; log: Segment[] }

export interface ThreadControl {
  burst(): void;
  read(): { waiting: number; parked: number; done: number };
}

/**
 * Ten threads and a stream of requests that compute, wait on I/O, and compute again. In a
 * platform pool the wait holds the thread. With virtual threads it lets go and another task steps in.
 */
export function createThreads(control: ThreadControl): Viz {
  const lanes: Lane[] = Array.from({ length: 10 }, () => ({ task: null, log: [] }));
  const waiting: Task[] = [];
  const parked: Task[] = [];
  let arriveIn = 0;
  let done = 0;
  let now = 0;
  control.burst = () => { for (let i = 0; i < 40; i++) waiting.push({ phase: 0, left: CPU }); };
  control.read = () => ({ waiting: waiting.length, parked: parked.length, done });

  const mark = (lane: Lane, io: boolean, dt: number) => {
    const last = lane.log[lane.log.length - 1];
    if (last && last.io === io && now - last.to < 0.02) last.to = now + dt;
    else lane.log.push({ from: now, to: now + dt, io });
  };
  const step = (dt: number) => {
    const virtual = config.threads === 'virtual';
    // Scaled so this small pool fills up at the same load as the real-sized one.
    arriveIn -= dt;
    while (arriveIn <= 0) {
      arriveIn += 1 / clamp((12.5 * config.rps) / 88_000, 0.6, 27);
      if (waiting.length < 400) waiting.push({ phase: 0, left: CPU });
    }
    for (let i = parked.length - 1; i >= 0; i--) {
      parked[i].left -= dt;
      if (parked[i].left <= 0) {
        const [task] = parked.splice(i, 1);
        waiting.unshift({ ...task, phase: 2, left: CPU });
      }
    }
    // Whichever free thread gets there first.
    const free = lanes.filter((l) => !l.task);
    while (free.length && waiting.length) free.splice(Math.floor(Math.random() * free.length), 1)[0].task = waiting.shift()!;
    for (const lane of lanes) {
      const task = lane.task;
      if (!task) continue;
      mark(lane, task.phase === 1, dt);
      task.left -= dt;
      if (task.left > 0) continue;
      if (task.phase === 0) {
        task.phase = 1;
        task.left = IO * (0.75 + Math.random() * 0.5);
        if (virtual) {
          parked.push(task);
          lane.task = null;
        }
      } else if (task.phase === 1) {
        task.phase = 2;
        task.left = CPU;
      } else {
        done++;
        lane.task = null;
      }
    }
    now += dt;
    for (const lane of lanes) while (lane.log.length && lane.log[0].to < now - SPAN) lane.log.shift();
  };

  return {
    click: () => control.burst(),
    cursor: () => 'pointer',
    frame(ctx, w, h, _t, dt) {
      for (let k = dt; k > 0; k -= 1 / 60) step(Math.min(k, 1 / 60));
      const virtual = config.threads === 'virtual';
      const bay = virtual ? Math.min(96, h * 0.32) : 0;
      const top = 24;
      const laneH = (h - top - bay - (virtual ? 30 : 4)) / lanes.length;
      const left = 66;
      const X = (s: number) => left + ((s - (now - SPAN)) / SPAN) * (w - left);
      ctx.textBaseline = 'alphabetic';
      ctx.font = `condensed 500 12.5px ${INK.mono}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = INK.mute;
      ctx.fillText('Queue', 0, 13);
      ctx.fillText(virtual ? '10 carrier threads' : '10 pool threads', left, 13);

      // Requests with no thread yet.
      const s = 7;
      const cols = 5;
      const rows = Math.floor((laneH * lanes.length - 18) / (s + 3));
      const shown = Math.min(waiting.length, cols * rows);
      ctx.fillStyle = waiting.length > 14 ? INK.sig : bone(0.75);
      for (let i = 0; i < shown; i++) ctx.fillRect((i % cols) * (s + 3), top + Math.floor(i / cols) * (s + 3), s, s);
      if (waiting.length > shown || waiting.length > 14) ctx.fillText(String(waiting.length), 0, top + laneH * lanes.length - 2);

      lanes.forEach((lane, i) => {
        const y = top + i * laneH;
        const bar = Math.max(6, laneH * 0.58);
        const by = y + (laneH - bar) / 2;
        ctx.fillStyle = INK.faint;
        ctx.fillRect(left, y + laneH / 2, w - left, 1);
        for (const g of lane.log) {
          const x0 = Math.max(left, X(g.from));
          const x1 = X(g.to);
          if (g.io) {
            ctx.fillStyle = metal(0.13);
            ctx.fillRect(x0, by, x1 - x0, bar);
            ctx.strokeStyle = metal(0.6);
            ctx.lineWidth = 1;
            ctx.strokeRect(x0 + 0.5, by + 0.5, Math.max(0, x1 - x0 - 1), bar - 1);
          } else {
            ctx.fillStyle = bone(0.92);
            ctx.fillRect(x0, by, Math.max(2, x1 - x0 - 1), bar);
          }
        }
      });
      ctx.fillStyle = sig(0.9);
      ctx.fillRect(w - 1.5, top, 1.5, laneH * lanes.length);

      if (virtual) {
        // Parked: waiting on I/O, holding no thread at all.
        const py = top + laneH * lanes.length + 24;
        ctx.fillStyle = INK.mute;
        ctx.fillText(`Parked on I/O, holding no thread: ${parked.length}`, 0, py - 6);
        const q = 10;
        const per = Math.floor(w / (q + 4));
        parked.forEach((task, i) => {
          const x = (i % per) * (q + 4);
          const y = py + 4 + Math.floor(i / per) * (q + 4);
          if (y + q > h) return;
          ctx.strokeStyle = metal(0.7);
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, q - 1, q - 1);
          const f = clamp(1 - task.left / (IO * 1.25));
          ctx.fillStyle = bone(0.55);
          ctx.fillRect(x + 2, y + 2 + (q - 4) * (1 - f), q - 4, (q - 4) * f);
        });
      }
    },
  };
}
