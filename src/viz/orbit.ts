import type { Viz } from '../ui/VizCanvas';
import { INK, bone, dot } from '../engine/theme';

/** The stack as rings around a core. Drag to turn it, point to read it. */
export const createOrbit = (stack: { group: string; items: string[] }[]): Viz => {
  let spin = 0;
  let inertia = 0;
  let lastX: number | null = null;
  let focus = -1;
  let glow = 0;
  return {
    cursor: () => 'grab',
    frame(ctx, w, h, t, dt, p) {
      if (p.down && p.inside) {
        if (lastX !== null) { const d = (p.x - lastX) * 0.007; spin += d; inertia = d / Math.max(dt, 0.008); }
        lastX = p.x;
      } else { lastX = null; spin += inertia * dt; inertia *= Math.exp(-dt * 1.8); }
      const colors = [INK.bone, INK.bone, INK.bone, INK.bone];
      const cx = w * 0.5, cy = h * 0.5;
      const R = Math.min(w * 0.46, h * 1.02);
      const flat = Math.min(0.42, (h * 0.42) / R);
      const nodes: { x: number; y: number; z: number; name: string; ring: number }[] = [];
      stack.forEach((g, ring) => {
        const r = R * (0.34 + 0.66 * (ring / Math.max(1, stack.length - 1)));
        g.items.forEach((name, i) => {
          const a = (i / g.items.length) * Math.PI * 2 + ring * 0.9 + t * (0.16 - ring * 0.028) + spin * (1 - ring * 0.12);
          nodes.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * flat, z: Math.sin(a), name, ring });
        });
      });
      let near = -1;
      if (p.inside) {
        let best = 34;
        nodes.forEach((n) => { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < best) { best = d; near = n.ring; } });
      }
      if (near !== -1) focus = near;
      glow += ((near === -1 ? 0 : 1) - glow) * Math.min(1, dt * 8);

      stack.forEach((_, ring) => {
        const r = R * (0.34 + 0.66 * (ring / Math.max(1, stack.length - 1)));
        ctx.strokeStyle = ring === focus && glow > 0.1 ? INK.sig : colors[ring % 4];
        ctx.globalAlpha = ring === focus ? 0.24 + glow * 0.5 : 0.24 - glow * 0.12;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(cx, cy, r, r * flat, 0, 0, 7); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 34);
      core.addColorStop(0, bone(0.95)); core.addColorStop(0.14, bone(0.4)); core.addColorStop(1, bone(0));
      ctx.fillStyle = core; dot(ctx, cx, cy, 34);

      nodes.sort((a, b) => a.z - b.z);
      const size = w < 420 ? 12 : 13.5;
      ctx.font = `500 ${size}px ${INK.text}`;
      ctx.textAlign = 'center';
      for (const n of nodes) {
        const on = n.ring === focus;
        const depth = 0.62 + (n.z + 1) * 0.19;
        ctx.globalAlpha = depth * (on ? 1 : 1 - glow * 0.62);
        ctx.fillStyle = on && glow > 0.1 ? INK.sig : colors[n.ring % 4];
        dot(ctx, n.x, n.y, 2.6 + (n.z + 1) * 1.3 + (on ? glow * 1.4 : 0));
        ctx.fillStyle = INK.bone;
        const half = ctx.measureText(n.name).width / 2;
        ctx.fillText(n.name, Math.min(w - half - 2, Math.max(half + 2, n.x)), n.y - 10);
      }
      ctx.globalAlpha = glow;
      if (focus >= 0) {
        ctx.fillStyle = INK.sig; ctx.textAlign = 'left';
        ctx.font = `condensed 500 13px ${INK.mono}`; ctx.fillText(stack[focus].group, 0, h - 5);
      }
      ctx.globalAlpha = 1;
    },
  };
};
