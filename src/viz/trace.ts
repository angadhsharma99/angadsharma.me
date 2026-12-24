import type { Viz } from '../ui/VizCanvas';
import { INK, bone, sig, chamferPath } from '../engine/theme';
import { Spring, SPRINGS } from '../engine/spring';

/** Trace board in its own units: 1 unit is 1 ms, rows are 19 units apart. */
const W = 420;
const ROW = 19;
const SPANS: { name: string; from: number; to: number; tone: number; many?: number }[] = [
  { name: 'GET /invoices', from: 0, to: 402, tone: 0.55 },
  { name: 'auth', from: 4, to: 24, tone: 0.34 },
  { name: 'load customers', from: 26, to: 66, tone: 0.34 },
  { name: 'load invoices', from: 68, to: 336, tone: 0.92, many: 48 },
  { name: 'apply rules', from: 340, to: 374, tone: 0.34 },
  { name: 'write JSON', from: 377, to: 400, tone: 0.34 },
];
const H = SPANS.length * ROW;

/** A request trace, and a loupe. At a glance one bar is a single slow query. Up close it is 48. */
export const createTrace = (): Viz => {
  const x = new Spring(0, SPRINGS.loupe);
  const y = new Spring(0, SPRINGS.loupe);
  let ready = false;

  /** What the loupe can show, in board units, with its two cut corners. */
  interface View { l: number; r: number; t: number; b: number; cut: number }
  const fits = (v: View, x0: number, y0: number, x1: number, y1: number) =>
    x0 >= v.l && x1 <= v.r && y0 >= v.t && y1 <= v.b && v.r - x1 + (y0 - v.t) >= v.cut && x0 - v.l + (v.b - y1) >= v.cut;

  const board = (ctx: CanvasRenderingContext2D, view?: View) => {
    ctx.lineWidth = 0.4;
    for (const [i, s] of SPANS.entries()) {
      const top = i * ROW + 3;
      const h = ROW - 7;
      if (s.many) {
        const step = (s.to - s.from) / s.many;
        const wide = step - (view ? 0.9 : 0.35);
        ctx.textAlign = 'center';
        if (view) {
          // The word is set to fit its own bar.
          ctx.font = `condensed 600 2px ${INK.mono}`;
          ctx.font = `condensed 600 ${Math.min(1.75, (2 * wide * 0.84) / ctx.measureText('query').width).toFixed(3)}px ${INK.mono}`;
        }
        for (let k = 0; k < s.many; k++) {
          const sx = s.from + k * step;
          if (view && (sx > view.r + 9 || sx + wide < view.l - 9)) continue;
          ctx.fillStyle = view ? sig() : bone(s.tone);
          ctx.globalAlpha = view ? 0.95 : 0.8;
          ctx.fillRect(sx, top, wide, h);
          // A bar cut off by the edge of the loupe goes without its label.
          if (view && fits(view, sx, top + 3, sx + wide, top + 8.6)) {
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#050506';
            ctx.fillText('query', sx + wide / 2, top + 5.2);
            ctx.fillText(`#${k + 1}`, sx + wide / 2, top + 8);
          }
        }
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = bone(s.tone);
        ctx.beginPath(); ctx.rect(s.from, top, s.to - s.from, h); ctx.fill();
      }
      if (view) {
        // Up close the name sits inside the part of the bar you can see, or is left out.
        if (s.many) continue;
        const l = Math.max(s.from, view.l) + 1.4;
        ctx.font = `600 3.6px ${INK.text}`;
        ctx.textAlign = 'left';
        const name = ctx.measureText(s.name).width;
        const x0 = [l, l + view.cut, Math.min(s.to, view.r) - 1.4 - name].find((v) => v + name <= Math.min(s.to, view.r) - 1 && fits(view, v, top + h / 2 - 2.4, v + name, top + h / 2 + 2.4));
        if (x0 === undefined) continue;
        ctx.fillStyle = s.tone > 0.5 ? '#050506' : INK.bone;
        ctx.fillText(s.name, x0, top + h / 2 + 1.25);
        continue;
      }
      const inside = i === 0;
      const after = !inside && s.to < 240 && !s.many;
      ctx.font = `500 9px ${INK.text}`;
      ctx.fillStyle = inside ? '#050506' : '#c9c8c4';
      ctx.textAlign = inside || after ? 'left' : 'right';
      ctx.fillText(s.name, inside ? 6 : after ? s.to + 5 : s.from - 5, top + h - 2.6);
    }
  };

  return {
    cursor: () => 'none',
    frame(ctx, w, h, t, dt, p) {
      const K = Math.min((w - 2) / W, (h - 46) / H, 1.9);
      const ox = (w - W * K) / 2;
      const oy = (h - 26 - H * K) / 2 + 6;
      if (!ready) { x.set(ox + 150 * K); y.set(oy + 60 * K); ready = true; }
      x.target = p.inside ? p.x : ox + (200 + Math.sin(t * 0.45) * 120) * K;
      y.target = p.inside ? p.y : oy + (66 + Math.sin(t * 0.8) * 9) * K;
      x.step(dt);
      y.step(dt);
      // Time ruler
      ctx.strokeStyle = INK.faint; ctx.lineWidth = 1;
      ctx.fillStyle = INK.mute; ctx.font = `condensed 450 11.5px ${INK.mono}`; ctx.textAlign = 'center';
      for (let ms = 0; ms <= 400; ms += 100) {
        const gx = ox + ms * K;
        ctx.beginPath(); ctx.moveTo(gx, oy - 6); ctx.lineTo(gx, oy + H * K + 2); ctx.stroke();
      }
      ctx.save(); ctx.translate(ox, oy); ctx.scale(K, K); board(ctx); ctx.restore();

      const r = Math.min(74, h * 0.29);
      const onMany = Math.floor((y.value - oy) / K / ROW) === 3;
      const Z = 5 / Math.max(1, K * 0.8);
      // The loupe stays whole inside the panel. What it magnifies is still the point under the pointer.
      const cx = Math.max(r + 1, Math.min(w - r - 1, x.value));
      const cy = Math.max(r + 1, Math.min(h - 24 - r, y.value));
      const cut = r * 0.34;
      ctx.save();
      chamferPath(ctx, cx - r, cy - r, r * 2, r * 2, cut); ctx.clip();
      ctx.fillStyle = INK.void; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.translate(cx, cy); ctx.scale(Z, Z); ctx.translate(-x.value, -y.value);
      ctx.translate(ox, oy); ctx.scale(K, K);
      // One line per millisecond, heavier every ten.
      const reach = r / Z / K;
      const mid = (x.value - ox) / K;
      const level = (y.value - oy) / K;
      ctx.lineWidth = 0.5 / Z / K;
      for (let ms = Math.ceil(mid - reach - 1); ms < mid + reach + 1; ms++) {
        ctx.strokeStyle = ms % 10 === 0 ? bone(0.34) : bone(0.1);
        ctx.beginPath(); ctx.moveTo(ms, level - reach - 1); ctx.lineTo(ms, level + reach + 1); ctx.stroke();
      }
      const rim = reach - 6 / Z / K;
      board(ctx, { l: mid - rim, r: mid + rim, t: level - rim, b: level + rim, cut: cut / Z / K });
      ctx.restore();
      ctx.strokeStyle = 'rgba(5,5,6,.85)'; ctx.lineWidth = 7;
      chamferPath(ctx, cx - r, cy - r, r * 2, r * 2, cut); ctx.stroke();
      ctx.strokeStyle = onMany ? INK.sig : INK.bone; ctx.lineWidth = 1.5;
      chamferPath(ctx, cx - r, cy - r, r * 2, r * 2, cut); ctx.stroke();

      const row = Math.floor((y.value - oy) / K / ROW);
      const ms = Math.round(mid);
      const span = SPANS[row];
      const found = span?.many && ms >= span.from && ms <= span.to;
      ctx.font = `condensed 450 12.5px ${INK.mono}`;
      ctx.textAlign = 'left'; ctx.fillStyle = INK.bone;
      ctx.fillText(`${Math.min(402, Math.max(0, ms))} ms`, 0, h - 4);
      ctx.textAlign = 'right'; ctx.fillStyle = found ? INK.sig : INK.mute;
      ctx.fillText(found ? '48 queries where 1 would do' : 'Sample trace', w, h - 4);
    },
  };
};
