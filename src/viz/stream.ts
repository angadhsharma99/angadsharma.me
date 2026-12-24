import type { Viz } from '../ui/VizCanvas';
import { INK, bone, metal, sig } from '../engine/theme';

type Check = [expression: string, ok: boolean];
type Tok = [text: string, tone?: 'key' | 'text' | 'call' | 'value', check?: Check];
interface Rule { code: Tok[]; result: string; fired: boolean }
const NL: Tok = ['\n'];

/** Example rules, written for this page. They show the idea, not anybody's production code. */
const RULES: Rule[] = [
  {
    fired: true,
    result: 'All true. The rule fires.',
    code: [
      ['rule', 'call'], ['('], ['"Escalate an overdue invoice"', 'text'], [')'], NL,
      ['  .'], ['when', 'call'], ['(inv -> '], ['inv.daysOverdue() '], ['> ', 'key'], ['30', 'value', ['42 > 30', true]], [')'], NL,
      ['  .'], ['and', 'call'], ['(inv -> '], ['inv.balance() '], ['>= ', 'key'], ['50_000', 'value', ['82,400 >= 50,000', true]], [')'], NL,
      ['  .'], ['and', 'call'], ['(inv -> '], ['!', 'key'], ['inv.disputed()', undefined, ['not disputed', true]], [')'], NL,
      ['  .'], ['then', 'call'], ['(collector::escalate);'],
    ],
  },
  {
    fired: false,
    result: 'One condition failed. The rule is skipped.',
    code: [
      ['rule', 'call'], ['('], ['"Send a gentle reminder"', 'text'], [')'], NL,
      ['  .'], ['when', 'call'], ['(inv -> '], ['inv.daysOverdue() '], ['> ', 'key'], ['0', 'value', ['4 > 0', true]], [')'], NL,
      ['  .'], ['and', 'call'], ['(inv -> '], ['inv.balance() '], ['> ', 'key'], ['0', 'value', ['1,250 > 0', true]], [')'], NL,
      ['  .'], ['and', 'call'], ['(inv -> '], ['!', 'key'], ['inv.remindedToday()', undefined, ['already reminded', false]], [')'], NL,
      ['  .'], ['then', 'call'], ['(mailer::remind);'],
    ],
  },
  {
    fired: true,
    result: 'True. The rule fires.',
    code: [
      ['rule', 'call'], ['('], ['"Stop chasing a paid invoice"', 'text'], [')'], NL,
      ['  .'], ['when', 'call'], ['(inv -> '], ['inv.balance() '], ['== ', 'key'], ['0', 'value', ['0 == 0', true]], [')'], NL,
      ['  .'], ['then', 'call'], ['(ledger::close);'],
    ],
  },
];
const TONES = { key: () => INK.metal, text: () => bone(0.72), call: () => INK.bone, value: () => INK.bone };

export interface StreamControl { next(): void }

/** A rule being read one token at a time, with each condition checked against a sample invoice. */
export function createStream(control: StreamControl): Viz {
  let which = 0;
  let count = 0;
  let wait = 0;
  let hold = 0;
  control.next = () => {
    which = (which + 1) % RULES.length;
    count = 0;
    wait = 0;
    hold = 0;
  };
  return {
    click: () => control.next(),
    cursor: () => 'pointer',
    frame(ctx, w, h, _t, dt) {
      const { code, result, fired } = RULES[which];
      if (count < code.length) {
        wait -= dt;
        if (wait <= 0) {
          count++;
          // Conditions take a beat, so there is time to read the verdict.
          wait = code[count - 1][2] ? 0.95 : 0.055 + code[count - 1][0].length * 0.006;
        }
      } else {
        hold += dt;
        if (hold > 4) control.next();
      }
      const size = Math.min(13.5, w / 29);
      const lead = size * 1.9;
      ctx.font = `condensed 450 ${size}px ${INK.mono}`;
      ctx.textAlign = 'left';
      let x = 0;
      let y = lead;
      let live: { x: number; y: number; check: Check } | null = null;
      for (let i = 0; i < count; i++) {
        const [text, tone, check] = code[i];
        if (text === '\n') { x = 0; y += lead; continue; }
        const tw = ctx.measureText(text).width;
        const age = count - i;
        if (age < 6) {
          ctx.fillStyle = metal((0.32 * (1 - age / 6)));
          ctx.fillRect(x, y - size, tw, lead * 0.78);
        }
        if (check) {
          ctx.fillStyle = check[1] ? bone(0.16) : sig(0.2);
          ctx.beginPath(); ctx.rect(x - 3, y - size - 1, tw + 6, lead * 0.8); ctx.fill();
          if (i === count - 1) live = { x, y, check };
          // A tick or a cross stays at the end of the line.
          ctx.strokeStyle = check[1] ? INK.bone : INK.sig;
          ctx.lineWidth = 1.75;
          const mx = w - 10, my = y - size * 0.36;
          ctx.beginPath();
          if (check[1]) { ctx.moveTo(mx - 5, my); ctx.lineTo(mx - 1, my + 4); ctx.lineTo(mx + 6, my - 5); }
          else { ctx.moveTo(mx - 4, my - 4); ctx.lineTo(mx + 4, my + 4); ctx.moveTo(mx + 4, my - 4); ctx.lineTo(mx - 4, my + 4); }
          ctx.stroke();
        }
        ctx.fillStyle = tone ? TONES[tone]() : '#a4a6ac';
        ctx.fillText(text, x, y);
        x += tw;
      }
      if (live) {
        const [expression, ok] = live.check;
        ctx.font = `condensed 500 ${size - 0.5}px ${INK.mono}`;
        const label = `${expression}  ${ok ? 'true' : 'false'}`;
        const bw = ctx.measureText(label).width + 24;
        const bx = Math.min(live.x, w - bw - 1);
        ctx.fillStyle = 'rgba(16,16,18,.98)';
        ctx.strokeStyle = ok ? bone(0.6) : sig(0.7);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.rect(bx + 0.5, live.y + 9, bw - 1, 28); ctx.fill(); ctx.stroke();
        ctx.fillStyle = ok ? INK.bone : INK.sig;
        ctx.fillText(label, bx + 12, live.y + 27);
      }
      if (count >= code.length) {
        const a = Math.min(1, hold * 3);
        ctx.globalAlpha = a;
        ctx.fillStyle = fired ? INK.bone : INK.sig;
        ctx.font = `500 15px ${INK.text}`;
        ctx.fillText(result, 0, Math.min(h - 6, y + lead * 1.5 + (1 - a) * 8));
        ctx.globalAlpha = 1;
      }
    },
  };
}
