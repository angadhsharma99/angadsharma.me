import type { Viz } from '../ui/VizCanvas';
import { INK, bone, metal, sig, dot } from '../engine/theme';
import { optics } from '../engine/optics';
import { clamp, lerp, smoothstep } from '../engine/spring';
import type { VisualId } from '../profile';

/** Snell's law at a flat boundary. Returns null past the critical angle. */
const snell = (dx: number, dy: number, nx: number, ny: number, eta: number): [number, number] | null => {
  const c = -(dx * nx + dy * ny);
  const k = 1 - eta * eta * (1 - c * c);
  return k < 0 ? null : [eta * dx + (eta * c - Math.sqrt(k)) * nx, eta * dy + (eta * c - Math.sqrt(k)) * ny];
};

/** Rays through a real lens cross-section. Reads the Lab's index and dispersion. */
export const createRefraction = (): Viz => {
  let ior = optics.ior;
  let spread = optics.dispersion;
  let aim = 0;
  return {
    frame(ctx, w, h, t, dt, p) {
      ior += (optics.ior - ior) * Math.min(1, dt * 7);
      spread += (optics.dispersion - spread) * Math.min(1, dt * 7);
      aim += ((p.inside ? (p.y / h - 0.5) * 0.5 : Math.sin(t * 0.4) * 0.16) - aim) * Math.min(1, dt * 4);
      const cx = w * 0.4, cy = h / 2, H = h * 0.41, R = H * 1.32;
      const bulge = R - Math.sqrt(R * R - H * H);
      const c1 = cx + R - bulge, c2 = cx - R + bulge; // centres of the left and right faces
      const half = Math.asin(H / R);
      ctx.beginPath();
      ctx.arc(c1, cy, R, Math.PI - half, Math.PI + half);
      ctx.arc(c2, cy, R, -half, half);
      ctx.closePath();
      const body = ctx.createLinearGradient(cx - bulge, cy - H, cx + bulge, cy + H);
      body.addColorStop(0, bone(0.26)); body.addColorStop(0.5, bone(0.04)); body.addColorStop(1, bone(0.2));
      ctx.fillStyle = body; ctx.fill();
      ctx.strokeStyle = bone(0.7); ctx.lineWidth = 1.25; ctx.stroke();
      ctx.strokeStyle = INK.faint; ctx.setLineDash([3, 5]);
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke(); ctx.setLineDash([]);

      const hit = (ox: number, oy: number, dx: number, dy: number, c: number, far: boolean) => {
        const fx = ox - c, fy = oy - cy, b = fx * dx + fy * dy, q = b * b - (fx * fx + fy * fy - R * R);
        return q < 0 ? null : far ? -b + Math.sqrt(q) : -b - Math.sqrt(q);
      };
      ctx.globalCompositeOperation = 'lighter';
      const n = 9;
      for (let i = 0; i < n; i++) {
        const y0 = cy + ((i / (n - 1)) * 2 - 1) * H * 0.8;
        const dir: [number, number] = [Math.cos(aim), Math.sin(aim)];
        const oy = y0 - Math.tan(aim) * cx;
        const d1 = hit(0, oy, dir[0], dir[1], c1, false);
        if (d1 === null) continue;
        const ax = dir[0] * d1, ay = oy + dir[1] * d1;
        if (Math.abs(ay - cy) > H) continue;
        ctx.strokeStyle = bone(0.55); ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(ax, ay); ctx.stroke();
        const tick = ((t * 0.32 + i * 0.13) % 1) * d1;
        ctx.fillStyle = 'rgba(255,255,255,.85)'; dot(ctx, dir[0] * tick, oy + dir[1] * tick, 1.6);
        for (const [k, color] of [[-1, 'rgba(255,92,72,.62)'], [0, 'rgba(92,235,130,.52)'], [1.3, 'rgba(86,130,255,.85)']] as const) {
          const m = Math.max(1.0001, ior + k * spread * 0.13);
          const inside = snell(dir[0], dir[1], (ax - c1) / R, (ay - cy) / R, 1 / m);
          if (!inside) continue;
          const d2 = hit(ax, ay, inside[0], inside[1], c2, true);
          if (d2 === null) continue;
          const bx = ax + inside[0] * d2, by = ay + inside[1] * d2;
          if (Math.abs(by - cy) > H * 1.02) continue;
          const out = snell(inside[0], inside[1], -(bx - c2) / R, -(by - cy) / R, m);
          ctx.strokeStyle = color; ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
          if (out) { const s = (w - bx) / Math.max(out[0], 0.05); ctx.lineTo(bx + out[0] * s, by + out[1] * s); }
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = INK.bone; ctx.font = `condensed 500 13px ${INK.mono}`; ctx.textAlign = 'left';
      ctx.fillText(`n = ${ior.toFixed(2)}`, 14, h - 14);
    },
  };
};

/** Facts on the left, rules in the middle, decisions on the right. Drag the line to run it yourself. */
const createRules = (): Viz => {
  const N = 20;
  const rows = Array.from({ length: N }, (_, i) => ({
    len: 0.35 + ((i * 7919) % 100) / 160,
    off: ((i * 104729) % 100) / 100,
    fires: i % 7 !== 3 && i % 5 !== 1,
  }));
  return {
    frame(ctx, w, h, t, _dt, p) {
      const mid = w * 0.5;
      const gap = (h + 8) / N;
      const scan = (p.inside ? p.y : ((t * 0.16) % 1.25) * h) - 10;
      // The engine: one column of glass the facts pass through.
      const g0 = ctx.createLinearGradient(mid - 17, 0, mid + 17, 0);
      g0.addColorStop(0, bone(0.2)); g0.addColorStop(0.5, metal(0.06)); g0.addColorStop(1, bone(0.16));
      ctx.fillStyle = g0; ctx.strokeStyle = bone(0.45); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.rect(mid - 17, 10, 34, h - 20); ctx.fill(); ctx.stroke();
      rows.forEach((r, i) => {
        const y = 14 + i * gap;
        if (y < 16 || y > h - 16) return;
        const met = smoothstep(-8, 40, scan - y);
        const drift = (1 - met) * (14 + r.off * 40);
        const L = w * 0.26 * r.len + 26;
        const color = met < 0.5 ? INK.metal : r.fires ? INK.bone : INK.sig;
        ctx.lineWidth = Math.min(7, gap * 0.44); ctx.lineCap = 'butt';
        ctx.globalAlpha = 0.4 + met * 0.6; ctx.strokeStyle = color;
        ctx.beginPath(); ctx.moveTo(mid - 28 - drift - L, y); ctx.lineTo(mid - 28 - drift, y); ctx.stroke();
        const go = r.fires ? smoothstep(26, 90, scan - y) : 0;
        if (go > 0.01) {
          ctx.globalAlpha = go; ctx.strokeStyle = INK.bone;
          ctx.beginPath(); ctx.moveTo(mid + 28, y); ctx.lineTo(mid + 28 + L * 0.62 * go, y); ctx.stroke();
        }
        // The rule itself: a gate that opens, or does not.
        ctx.globalAlpha = 0.35 + met * 0.65; ctx.fillStyle = color;
        const s = 4 + met * 1.6;
        ctx.beginPath(); ctx.moveTo(mid, y - s); ctx.lineTo(mid + s, y); ctx.lineTo(mid, y + s); ctx.lineTo(mid - s, y); ctx.fill();
      });
      ctx.globalAlpha = 1;
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, bone(0)); g.addColorStop(0.5, bone(0.8)); g.addColorStop(1, bone(0));
      ctx.strokeStyle = g; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, scan); ctx.lineTo(w, scan); ctx.stroke();
    },
  };
};

/** Two cold starts, drawn to scale: sixty steps against three. */
const createStartup = (): Viz => {
  const COLS = 12, ROWS = 5, TOTAL = COLS * ROWS;
  let clock = 0;
  return {
    click: () => (clock = 0),
    cursor: () => 'pointer',
    frame(ctx, w, h, t, dt) {
      clock += dt;
      if (clock > 9.5) clock = 0;
      const RUN = 6.6;
      const before = clamp(clock / RUN) * TOTAL;
      const after = clamp(clock / (RUN * 0.05)) * 3;
      const pad = w * 0.09;
      const size = Math.min((w - pad * 2) / COLS, (h * 0.52) / ROWS);
      const ox = (w - size * COLS) / 2;
      const oy = h * 0.13 + 8;
      const cell = (x: number, y: number, on: number, color: string) => {
        const s = size * (0.66 + on * 0.12);
        ctx.fillStyle = on > 0.02 ? color : bone(0.13);
        ctx.globalAlpha = on > 0.02 ? 0.3 + on * 0.7 : 1;
        ctx.beginPath(); ctx.rect(x + (size - s) / 2, y + (size - s) / 2, s, s); ctx.fill();
        ctx.globalAlpha = 1;
      };
      for (let i = 0; i < TOTAL; i++) cell(ox + (i % COLS) * size, oy + Math.floor(i / COLS) * size, clamp(before - i), INK.sig);
      const y2 = oy + ROWS * size + h * 0.17;
      for (let i = 0; i < 3; i++) cell(ox + i * size, y2, clamp(after - i), INK.bone);
      const ready = clock > RUN * 0.05;
      ctx.textAlign = 'left'; ctx.font = `500 14px ${INK.text}`;
      ctx.fillStyle = INK.bone;
      ctx.fillText('Spring agent, starting', ox + 3, oy - 9);
      ctx.fillText('Spring Boot agent', ox + 3, y2 - 9);
      if (ready) {
        const glow = 0.65 + Math.sin(t * 4) * 0.2;
        ctx.globalAlpha = Math.min(1, (clock - RUN * 0.05) * 4);
        ctx.fillStyle = sig(glow);
        dot(ctx, ox + size * 3 + 20, y2 + size / 2, 5);
        ctx.fillStyle = INK.bone; ctx.fillText('Ready, and already working', ox + size * 3 + 34, y2 + size / 2 + 5);
        ctx.globalAlpha = 1;
      }
    },
  };
};

/** Requests queue on the UI machines, until the API layer takes the work. Click to switch. */
const createOffload = (): Viz => {
  const dots = Array.from({ length: 96 }, (_, i) => ({
    u: (i * 0.618) % 1, v: 0.17 + ((i * 37) % 10) / 100, lane: i % 3, y: 0.5, j: (((i * 7919) % 100) / 100 - 0.5) * 0.08, via: 0,
  }));
  const heat = [0, 0, 0];
  let forced: boolean | null = null;
  let mix = 0;
  return {
    click: () => (forced = !(forced ?? mix > 0.5)),
    cursor: () => 'pointer',
    frame(ctx, w, h, t, dt) {
      const on = forced ?? t % 14 > 5.5;
      mix += ((on ? 1 : 0) - mix) * Math.min(1, dt * 2.2);
      const laneY = (l: number) => (0.17 + l * 0.19) * h;
      const apiY = h * 0.84;
      const wx = w * 0.52;
      const spread = (u: number) => smoothstep(0.06, 0.4, u) * (1 - smoothstep(0.7, 0.96, u));
      const path = (u: number, l: number, via: number) => lerp(h / 2, lerp(laneY(l), apiY, via), spread(u));
      ctx.lineWidth = 1;
      for (let l = 0; l < 3; l++) {
        ctx.strokeStyle = INK.line; ctx.beginPath();
        for (let i = 0; i <= 50; i++) ctx.lineTo((i / 50) * w, path(i / 50, l, 0));
        ctx.stroke();
      }
      ctx.strokeStyle = bone((0.12 + mix * 0.4)); ctx.beginPath();
      for (let i = 0; i <= 50; i++) ctx.lineTo((i / 50) * w, path(i / 50, 0, 1));
      ctx.stroke();
      const near = [0, 0, 0];
      dots.forEach((d, i) => {
        const goesApi = i % 5 !== 0 && mix > (i % 10) / 11;
        d.via += ((goesApi ? 1 : 0) - d.via) * Math.min(1, dt * 5);
        const atVm = d.via < 0.5 && Math.abs(d.u - 0.52) < 0.06;
        if (atVm) near[d.lane]++;
        // A crowded machine slows everything passing through it.
        d.u += d.v * dt * (atVm ? 1 - heat[d.lane] * 0.86 : 1) * (1 + mix * 0.7);
        if (d.u > 1) { d.u -= 1; d.lane = (d.lane + 1) % 3; }
        const goal = path(d.u, d.lane, d.via) / h + d.j;
        d.y += (goal - d.y) * Math.min(1, dt * 7);
        ctx.fillStyle = d.via > 0.5 ? INK.bone : heat[d.lane] > 0.5 ? INK.sig : INK.metal;
        dot(ctx, d.u * w, d.y * h, 2.4);
      });
      ctx.font = `500 13.5px ${INK.text}`; ctx.textAlign = 'left';
      for (let l = 0; l < 3; l++) {
        heat[l] += (clamp((near[l] - 2) / 9) - heat[l]) * Math.min(1, dt * 1.6);
        const y = laneY(l), a = heat[l];
        ctx.fillStyle = a > 0.5 ? sig(0.2 + a * 0.5) : 'rgba(22,22,25,.92)';
        ctx.strokeStyle = a > 0.5 ? INK.sig : bone(0.45);
        ctx.beginPath(); ctx.rect(wx - 34, y - 15, 68, 30); ctx.fill(); ctx.stroke();
        ctx.fillStyle = INK.bone; ctx.textAlign = 'center'; ctx.fillText(`UI VM ${l + 1}`, wx, y + 5);
      }
      ctx.fillStyle = 'rgba(22,22,25,.92)'; ctx.strokeStyle = bone((0.3 + mix * 0.7));
      ctx.beginPath(); ctx.rect(wx - 58, apiY - 18, 116, 36); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK.bone; ctx.fillText('API layer', wx, apiY + 5);
      ctx.textAlign = 'left'; ctx.fillStyle = mix > 0.5 ? INK.bone : INK.sig;
      ctx.fillText(mix > 0.5 ? 'After' : 'Before', 34, 42);
    },
  };
};

/** Agents working through a wall of invoices. Click to add another. */
const createAgents = (): Viz => {
  const COLS = 17, ROWS = 9;
  const done = new Float32Array(COLS * ROWS);
  const agents = [0, 1, 2].map((i) => ({ at: i * 47, x: -1, y: -1 }));
  return {
    click() { if (agents.length < 7) agents.push({ at: Math.floor(Math.random() * COLS * ROWS), x: -1, y: -1 }); else agents.length = 3; },
    cursor: () => 'pointer',
    frame(ctx, w, h, _t, dt, p) {
      const size = Math.min((w - 36) / COLS, (h - 36) / ROWS);
      const ox = (w - size * COLS) / 2, oy = (h - size * ROWS) / 2;
      const place = (i: number) => {
        const row = Math.floor(i / COLS), c = i % COLS;
        return { x: ox + ((row % 2 ? COLS - 1 - c : c) + 0.5) * size, y: oy + (row + 0.5) * size };
      };
      for (const a of agents) {
        a.at = (a.at + dt * 13) % (COLS * ROWS);
        const spot = place(Math.floor(a.at));
        const next = place((Math.floor(a.at) + 1) % (COLS * ROWS));
        const f = a.at % 1;
        const tx = lerp(spot.x, next.x, f), ty = lerp(spot.y, next.y, f);
        if (a.x < 0) { a.x = tx; a.y = ty; }
        a.x += (tx - a.x) * Math.min(1, dt * 16);
        a.y += (ty - a.y) * Math.min(1, dt * 16);
        done[Math.floor(a.at)] = 1;
      }
      for (let i = 0; i < done.length; i++) {
        done[i] = Math.max(0, done[i] - dt * 0.17);
        const { x, y } = place(i);
        const v = done[i];
        const near = p.inside ? Math.exp(-((x - p.x) ** 2 + (y - p.y) ** 2) / 2600) : 0;
        const s = size * (0.72 + near * 0.12), sh = s * 0.92;
        ctx.fillStyle = v > 0.02 ? bone((0.12 + v * 0.62)) : bone((0.12 + near * 0.3));
        ctx.beginPath(); ctx.rect(x - s / 2, y - sh / 2, s, sh); ctx.fill();
        // Each cell is a small invoice: two lines and a total.
        ctx.fillStyle = v > 0.35 ? 'rgba(5,5,6,.75)' : bone(0.34);
        ctx.fillRect(x - s * 0.32, y - sh * 0.26, s * 0.64, 1.3);
        ctx.fillRect(x - s * 0.32, y - sh * 0.04, s * 0.42, 1.3);
        ctx.fillRect(x + s * 0.08, y + sh * 0.2, s * 0.24, 2);
      }
      for (const a of agents) {
        const g = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, size * 1.15);
        g.addColorStop(0, bone(1)); g.addColorStop(0.24, sig(0.85)); g.addColorStop(1, sig(0));
        ctx.fillStyle = g; dot(ctx, a.x, a.y, size * 1.15);
      }
    },
  };
};

/** Waves crossing a field of points, and a seismograph that feels them. Click to start one. */
const createQuake = (): Viz => {
  const events: { x: number; y: number; at: number; m: number }[] = [];
  const trace = new Float32Array(180);
  let head = 0, wait = 0, now = 0, tick = 0;
  return {
    click(x, y, w, h) { events.push({ x: x / w, y: y / h, at: now, m: 1.25 }); },
    cursor: () => 'crosshair',
    frame(ctx, w, h, t, dt) {
      now = t;
      wait -= dt;
      if (wait <= 0) { wait = 3.6; events.push({ x: 0.15 + Math.random() * 0.7, y: 0.12 + Math.random() * 0.5, at: t, m: 0.55 + Math.random() * 0.5 }); }
      while (events.length && t - events[0].at > 5) events.shift();
      const field = h - 62, step = 17;
      const home = { x: w * 0.5, y: field * 0.62 };
      const shake = (x: number, y: number) => {
        let dx = 0, dy = 0, e = 0;
        for (const q of events) {
          const age = t - q.at, qx = q.x * w, qy = q.y * h;
          const d = Math.hypot(x - qx, y - qy) || 1;
          const a = Math.exp(-(((d - age * 105) / 24) ** 2)) * q.m * Math.exp(-age * 0.5);
          dx += ((x - qx) / d) * a * 9; dy += ((y - qy) / d) * a * 9; e += a;
        }
        return { dx, dy, e };
      };
      for (let y = step * 0.6; y < field; y += step) {
        for (let x = step * 0.6; x < w; x += step) {
          const s = shake(x, y);
          ctx.fillStyle = s.e > 0.12 ? sig(Math.min(1, 0.25 + s.e)) : bone(0.3);
          dot(ctx, x + s.dx, y + s.dy, 1.4 + Math.min(1.8, s.e * 2));
        }
      }
      for (const q of events) {
        const age = t - q.at;
        ctx.globalAlpha = Math.max(0, 1 - age / 5); ctx.fillStyle = INK.sig;
        dot(ctx, q.x * w, q.y * h, 4 * q.m);
      }
      ctx.globalAlpha = 1;
      const here = shake(home.x, home.y).e;
      ctx.strokeStyle = here > 0.1 ? INK.sig : INK.bone; ctx.lineWidth = 2;
      const box = 8 + here * 9;
      ctx.strokeRect(home.x - box, home.y - box, box * 2, box * 2);
      ctx.fillStyle = INK.bone; dot(ctx, home.x, home.y, 3);
      ctx.font = `500 13px ${INK.text}`; ctx.textAlign = 'left';
      ctx.fillText(here > 0.1 ? 'Nearby event' : 'You', home.x + 15, home.y + 5);
      tick += dt;
      while (tick > 1 / 45) {
        tick -= 1 / 45; head = (head + 1) % trace.length;
        trace[head] = here * Math.sin(t * 46) + (Math.random() - 0.5) * 0.05;
      }
      ctx.strokeStyle = INK.bone; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let i = 0; i < trace.length; i++) ctx.lineTo((i / (trace.length - 1)) * w, h - 28 - clamp(trace[(head + 1 + i) % trace.length], -1, 1) * 23);
      ctx.stroke();
    },
  };
};

/** Six rooms, five locked doors. Each one opens when the key in the room before it is found. */
const createRooms = (): Viz => {
  const route: [number, number][] = [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1]];
  const lit = route.map(() => 0);
  const doors = route.map(() => 0);
  let time = 0;
  return {
    click: () => (time = 0),
    cursor: () => 'pointer',
    frame(ctx, w, h, t, dt, p) {
      time += dt;
      const PER = 2.3, all = route.length * PER + 2.2;
      if (time > all) { time = 0; }
      const at = Math.min(route.length - 1, Math.floor(time / PER));
      const f = clamp((time - at * PER) / PER);
      const lean = p.inside ? (p.x / w - 0.5) * 0.16 : Math.sin(t * 0.3) * 0.05;
      const U = Math.min(w / 5.7, h / 3.35);
      const iso = (x: number, y: number, z = 0): [number, number] => {
        const gx = x - 1.5, gy = y - 1;
        return [w / 2 + (gx - gy) * U * (0.86 + lean), h * 0.55 + (gx + gy) * U * (0.48 - lean * 0.4) - z * U];
      };
      const poly = (pts: [number, number][], fill: string, stroke?: string) => {
        ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
      };
      const order = route.map((_, i) => i).sort((a, b) => route[a][0] + route[a][1] - route[b][0] - route[b][1]);
      const m = 0.05, H = 0.42;
      for (const i of order) {
        const [x, y] = route[i];
        lit[i] += ((time > 0.05 && i <= at ? 1 : 0) - lit[i]) * Math.min(1, dt * 4);
        const a = lit[i];
        poly([iso(x + m, y + m), iso(x + 1 - m, y + m), iso(x + 1 - m, y + 1 - m), iso(x + m, y + 1 - m)], bone(0.05 + a * 0.17), bone((0.16 + a * 0.3)));
        const wall = bone((0.07 + a * 0.13)), edge = bone((0.14 + a * 0.4));
        poly([iso(x + m, y + m), iso(x + 1 - m, y + m), iso(x + 1 - m, y + m, H), iso(x + m, y + m, H)], wall, edge);
        poly([iso(x + m, y + m), iso(x + m, y + 1 - m), iso(x + m, y + 1 - m, H), iso(x + m, y + m, H)], wall, edge);
      }
      for (let i = 0; i < route.length - 1; i++) {
        const open = i < at || (i === at && f > 0.62);
        doors[i] += ((open ? 1 : 0) - doors[i]) * Math.min(1, dt * 6);
        const [ax, ay] = route[i], [bx, by] = route[i + 1];
        const cx = (ax + bx) / 2 + 0.5, cy = (ay + by) / 2 + 0.5, across = ax !== bx;
        const z = 0.36 * (1 - doors[i]);
        const d = 0.17;
        const l: [number, number] = across ? [cx, cy - d] : [cx - d, cy], r: [number, number] = across ? [cx, cy + d] : [cx + d, cy];
        ctx.strokeStyle = doors[i] > 0.5 ? INK.bone : INK.sig; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(...iso(...l)); ctx.lineTo(...iso(...r)); ctx.stroke();
        if (z > 0.02) poly([iso(...l), iso(...r), iso(...r, z), iso(...l, z)], sig(0.42), INK.sig);
      }
      // In each room: walk to the key, then to the door.
      const [rx, ry] = route[at];
      const key: [number, number] = [rx + (at % 2 ? 0.28 : 0.72), ry + (at % 3 ? 0.3 : 0.7)];
      const from: [number, number] = at ? [(route[at - 1][0] + rx) / 2 + 0.5, (route[at - 1][1] + ry) / 2 + 0.5] : [rx + 0.2, ry + 0.3];
      const to: [number, number] = at < route.length - 1 ? [(route[at + 1][0] + rx) / 2 + 0.5, (route[at + 1][1] + ry) / 2 + 0.5] : [rx + 0.5, ry + 0.5];
      const a = smoothstep(0, 0.5, f), b = smoothstep(0.66, 1, f);
      const px = lerp(lerp(from[0], key[0], a), to[0], b), py = lerp(lerp(from[1], key[1], a), to[1], b);
      if (f < 0.5) {
        const [kx, ky] = iso(key[0], key[1], 0.13 + Math.sin(t * 4) * 0.02);
        ctx.fillStyle = INK.sig; dot(ctx, kx, ky, 4.5);
        ctx.strokeStyle = INK.sig; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + 11, ky + 5); ctx.stroke();
      }
      const [qx, qy] = iso(px, py, 0.1);
      const g = ctx.createRadialGradient(qx, qy, 0, qx, qy, U * 0.32);
      g.addColorStop(0, bone(1)); g.addColorStop(0.2, bone(0.9)); g.addColorStop(1, bone(0));
      ctx.fillStyle = g; dot(ctx, qx, qy, U * 0.32);
    },
  };
};

/** Filings leave the registers, pass a contract check, and an ownership chart grows from them. Made-up data. */
const createRegistry = (): Viz => {
  // Parent, column, row of each box on the chart.
  const TREE: [parent: number, x: number, y: number, name: string][] = [
    [-1, 0.5, 0, 'Company'], [0, 0, 1, 'Director'], [0, 0.5, 1, 'Officer'], [0, 1, 1, 'Holding'], [3, 0.5, 2, 'Fund'], [3, 1, 2, 'Owner'],
  ];
  const papers = Array.from({ length: 9 }, (_, i) => ({ u: -i * 0.16, lane: i % 4, bad: false, fall: 0 }));
  let grown = TREE.length;
  let rest = 0;
  let sent = 0;
  let spoil = false;
  return {
    cursor: () => 'pointer',
    click: () => { spoil = true; },
    frame(ctx, w, h, t, dt) {
      const small = w < 420;
      const left = small ? 18 : 34;
      const bw = small ? 46 : 74;
      const top = h * 0.19;
      const gap = (h * 0.62) / 4;
      const laneY = (l: number) => top + gap * (l + 0.5);
      const gate = w * (small ? 0.4 : 0.42);
      const chart = { x: w * (small ? 0.53 : 0.53), y: h * 0.24, w: w * (small ? 0.42 : 0.4), h: h * 0.52 };
      ctx.font = `500 ${small ? 12 : 13.5}px ${INK.text}`;
      ctx.lineWidth = 1;
      // The registers: ledgers, seen edge on
      for (let l = 0; l < 4; l++) {
        const y = laneY(l);
        const bh = gap * 0.56;
        ctx.strokeStyle = INK.line;
        ctx.beginPath(); ctx.moveTo(left + bw, y); ctx.lineTo(gate, h / 2 + (y - h / 2) * 0.3); ctx.stroke();
        ctx.fillStyle = 'rgba(16,16,19,.94)'; ctx.strokeStyle = metal(0.8);
        ctx.beginPath(); ctx.rect(left, y - bh / 2, bw, bh); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = metal(0.45);
        for (let i = 1; i < 4; i++) { const ry = y - bh / 2 + (bh * i) / 4; ctx.beginPath(); ctx.moveTo(left + 7, ry); ctx.lineTo(left + bw - (i === 2 ? 22 : 9), ry); ctx.stroke(); }
        ctx.fillStyle = INK.sig; ctx.fillRect(left, y - bh / 2, 3, bh);
      }
      // The check everything passes through
      ctx.strokeStyle = bone(0.7);
      ctx.beginPath(); ctx.moveTo(gate, h * 0.24); ctx.lineTo(gate, h * 0.76); ctx.stroke();
      ctx.strokeStyle = bone(0.2);
      ctx.beginPath(); ctx.moveTo(gate, h / 2); ctx.lineTo(chart.x + chart.w * 0.5, h / 2); ctx.stroke();

      for (const p of papers) {
        p.u += dt * 0.34;
        if (p.u > 1 || p.fall > 1) {
          p.u = -0.44; p.fall = 0; p.lane = (p.lane + 1 + (sent % 2)) % 4;
          p.bad = spoil || ++sent % 11 === 0;
          spoil = false;
        }
        if (p.u < 0) continue;
        const y0 = laneY(p.lane);
        const y1 = h / 2 + (y0 - h / 2) * 0.3;
        const k = Math.min(1, p.u / 0.62);
        let x = lerp(left + bw, gate, k);
        let y = lerp(y0, y1, k);
        if (p.u > 0.62) {
          if (p.bad) { p.u = 0.63; p.fall += dt * 1.1; y += p.fall * p.fall * h * 0.42; }
          else {
            const s = (p.u - 0.62) / 0.38;
            x = lerp(gate, chart.x + chart.w * 0.5, s); y = lerp(y1, h / 2, smoothstep(0, 0.4, s));
            if (s > 0.94 && rest <= 0) grown = Math.min(TREE.length, grown + dt * 9);
          }
        }
        const s = small ? 9 : 12;
        ctx.globalAlpha = p.bad ? 1 - p.fall * 0.9 : p.u > 0.9 ? (1 - p.u) * 10 : 1;
        ctx.fillStyle = p.bad ? INK.sig : INK.bone;
        ctx.beginPath(); ctx.moveTo(x - s / 2, y - s * 0.65); ctx.lineTo(x + s / 2 - 3, y - s * 0.65); ctx.lineTo(x + s / 2, y - s * 0.65 + 3); ctx.lineTo(x + s / 2, y + s * 0.65); ctx.lineTo(x - s / 2, y + s * 0.65); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // The chart
      if (grown >= TREE.length) { rest += dt; if (rest > 3.4) { grown = 0; rest = 0; } }
      const nw = small ? Math.max(38, chart.w * 0.32) : Math.min(86, chart.w * 0.3);
      const at = (i: number): [number, number] => [chart.x + nw / 2 + TREE[i][1] * (chart.w - nw), chart.y + (TREE[i][2] / 2) * chart.h];
      const nh = small ? 24 : 30;
      TREE.forEach(([parent, , , name], i) => {
        const a = clamp(grown - i);
        if (!a) return;
        const [x, y] = at(i);
        ctx.globalAlpha = a;
        if (parent >= 0) {
          const [px, py] = at(parent);
          const mid = (py + y) / 2;
          ctx.strokeStyle = bone(0.5);
          ctx.beginPath(); ctx.moveTo(px, py + nh / 2); ctx.lineTo(px, mid); ctx.lineTo(x, mid); ctx.lineTo(x, y - nh / 2); ctx.stroke();
        }
        const owner = i === 5;
        ctx.fillStyle = owner ? sig(0.2 + 0.12 * Math.sin(t * 4)) : i === 0 ? INK.bone : 'rgba(16,16,19,.95)';
        ctx.strokeStyle = owner ? INK.sig : bone(0.7);
        ctx.beginPath(); ctx.rect(x - nw / 2, y - nh / 2, nw, nh); ctx.fill(); ctx.stroke();
        ctx.fillStyle = i === 0 ? '#050506' : INK.bone; ctx.textAlign = 'center';
        ctx.fillText(name, x, y + 4.5, nw - 6);
      });
      ctx.globalAlpha = 1;
      ctx.font = `condensed 500 ${small ? 12 : 13}px ${INK.mono}`;
      ctx.fillStyle = INK.mute; ctx.textAlign = 'left'; ctx.fillText('Registers', left, h * 0.13);
      ctx.textAlign = 'center'; ctx.fillText('Check', gate, h * 0.19);
      if (!small) { ctx.textAlign = 'right'; ctx.fillText('Sample data', w - 34, h * 0.13); }
    },
  };
};

export const PROJECT_VISUALS: Record<VisualId, () => Viz> = {
  registry: createRegistry,
  refraction: createRefraction,
  rules: createRules,
  startup: createStartup,
  offload: createOffload,
  agents: createAgents,
  quake: createQuake,
  rooms: createRooms,
};
