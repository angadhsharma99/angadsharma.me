import type { Viz } from '../ui/VizCanvas';
import { bone, INK, metal, sig } from '../engine/theme';
import { clamp } from '../engine/spring';
import { MODEL, RPS_MIN, config, topic } from '../jvm/service';

interface Event { p: number; x: number; v: number }

/** Six Kafka partitions feeding a consumer group, over two service contracts being called. */
export function createEvents(): Viz {
  const flying: Event[] = [];
  const pile = new Float32Array(MODEL.partitions);
  const calls: { row: number; x: number; back: boolean }[] = [];
  let sendIn = 0;
  let callIn = 0;
  let row = 0;
  return {
    frame(ctx, w, h, _t, dt) {
      const small = w < 430;
      const load = Math.log(config.rps / RPS_MIN) / Math.log(250);
      const left = small ? 84 : 112;
      const right = w - (small ? 84 : 116);
      const contracts = 84;
      const top = 22;
      const rowH = (h - top - contracts - 14) / MODEL.partitions;
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 1;

      for (sendIn -= dt; sendIn <= 0; sendIn += 1 / (7 + load * 26)) flying.push({ p: Math.floor(Math.random() * MODEL.partitions), x: 0, v: 0.55 + Math.random() * 0.25 });
      for (let p = 0; p < MODEL.partitions; p++) {
        // The pile in front of a consumer is its lag, on a log scale.
        const lag = topic.end[p] - topic.committed[p];
        const want = lag < 2 ? 0 : clamp(Math.log10(lag) / 4.6) * 0.8;
        pile[p] += (want - pile[p]) * (1 - Math.exp(-dt * 6));
      }

      ctx.font = `condensed 450 12px ${INK.mono}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = INK.mute;
      ctx.fillText('Offset', 0, 7);
      ctx.textAlign = 'right';
      ctx.fillText('Consumer', w, 7);
      for (let p = 0; p < MODEL.partitions; p++) {
        const y = top + rowH * (p + 0.5);
        ctx.fillStyle = INK.line;
        ctx.fillRect(left, Math.round(y), right - left, 1);
        ctx.textAlign = 'left';
        ctx.fillStyle = INK.bone;
        ctx.fillText(`p${p}`, 0, y + 1);
        ctx.fillStyle = INK.mute;
        ctx.fillText(Math.floor(topic.committed[p]).toLocaleString('en-US'), 24, y + 1);
        const n = Math.floor((pile[p] * (right - left)) / 9);
        ctx.fillStyle = INK.sig;
        for (let i = 0; i < n; i++) ctx.fillRect(right - 8 - i * 9, y - 3.5, 7, 7);
      }
      for (let i = flying.length - 1; i >= 0; i--) {
        const e = flying[i];
        e.x += dt * e.v;
        const stopAt = 1 - pile[e.p];
        if (e.x >= stopAt) { flying.splice(i, 1); continue; }
        const x = left + e.x * (right - left);
        const y = top + rowH * (e.p + 0.5);
        const tail = ctx.createLinearGradient(x - 26, 0, x, 0);
        tail.addColorStop(0, bone(0));
        tail.addColorStop(1, bone(0.7));
        ctx.fillStyle = tail;
        ctx.fillRect(Math.max(left, x - 26), y - 1, Math.min(26, x - left), 2);
        ctx.fillStyle = INK.bone;
        ctx.fillRect(x - 3, y - 3, 6, 6);
      }

      // Who owns what. The brackets move when the group rebalances.
      let p = 0;
      while (p < MODEL.partitions) {
        const owner = topic.owner[p];
        let q = p;
        while (q + 1 < MODEL.partitions && topic.owner[q + 1] === owner) q++;
        const y0 = top + rowH * (p + 0.22);
        const y1 = top + rowH * (q + 0.78);
        const none = owner < 0;
        ctx.strokeStyle = none ? sig(0.9) : bone(0.7);
        ctx.setLineDash(none ? [3, 3] : []);
        ctx.beginPath();
        ctx.moveTo(right + 6, y0); ctx.lineTo(right + 14, y0); ctx.lineTo(right + 14, y1); ctx.lineTo(right + 6, y1);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.textAlign = 'right';
        ctx.fillStyle = none ? INK.sig : INK.bone;
        ctx.fillText(none ? 'moving' : small ? `c-${owner}` : `consumer-${owner}`, w, (y0 + y1) / 2 + 1);
        p = q + 1;
      }

      // Two contracts, called and answered.
      const cy = h - contracts + 22;
      const rows = [['REST', 'POST /v1/invoices', '202'], ['gRPC', 'InvoiceService/Submit', 'OK']] as const;
      callIn -= dt;
      if (callIn <= 0) {
        callIn = 0.62;
        calls.push({ row: row++ % 2, x: 0, back: false });
      }
      const nameEnd = small ? 150 : 232;
      const lineEnd = w - 44;
      rows.forEach(([kind, path, ok], i) => {
        const y = cy + i * 34;
        ctx.textAlign = 'left';
        ctx.fillStyle = INK.bone;
        ctx.fillText(kind, 0, y);
        ctx.fillStyle = INK.mute;
        ctx.fillText(small ? path.replace('InvoiceService', 'Invoices') : path, 40, y);
        const live = calls.filter((c) => c.row === i);
        // A square pulse on the line for each call in flight.
        ctx.beginPath();
        ctx.moveTo(nameEnd, y + 6);
        for (const c of [...live].sort((a, b) => a.x - b.x)) {
          const x = nameEnd + c.x * (lineEnd - nameEnd);
          const wide = i ? 9 : 17;
          ctx.lineTo(x, y + 6); ctx.lineTo(x, y - 7); ctx.lineTo(x + wide, y - 7); ctx.lineTo(x + wide, y + 6);
        }
        ctx.lineTo(lineEnd, y + 6);
        ctx.strokeStyle = metal(0.85);
        ctx.stroke();
        const fresh = live.some((c) => c.x > 0.9);
        ctx.textAlign = 'right';
        ctx.fillStyle = fresh ? INK.sig : INK.mute;
        ctx.fillText(ok, w, y);
      });
      for (let i = calls.length - 1; i >= 0; i--) {
        calls[i].x += dt * (calls[i].row ? 0.95 : 0.7);
        if (calls[i].x >= 0.97) calls.splice(i, 1);
      }
      ctx.textBaseline = 'alphabetic';
    },
  };
}
