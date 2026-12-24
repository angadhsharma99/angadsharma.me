import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FloatingGlass } from '../glass/FloatingGlass';
import { Dialog } from '../ui/Dialog';
import { IconClose } from '../ui/Icons';
import { Scramble } from '../ui/Scramble';
import { motion } from '../engine/ticker';
import { BASIS, type DesignRecord, type Part, type PartKind, type Rfc } from '../engineering';

interface DossierProps {
  /** Changes when the drawer moves on to another subject. */
  id: string;
  label: string;
  code: string;
  facts: string[];
  onClose: () => void;
  children: ReactNode;
}

/** Under a finger, the drawer can be pushed back off the side it came from. */
function useSwipeAway(onClose: () => void) {
  const ref = useRef<HTMLElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let from: { x: number; y: number; t: number } | null = null;
    let going = false;
    let dx = 0;
    const start = (e: TouchEvent) => {
      const board = (e.target as Element).closest<HTMLElement>('.board');
      // A drawing that still has room to scroll keeps the finger.
      from = e.touches.length > 1 || (board && board.scrollLeft > 2) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp };
      if (board && board.scrollWidth > board.clientWidth + 2) from = null;
      going = false;
      dx = 0;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      dx = e.touches[0].clientX - from.x;
      const dy = e.touches[0].clientY - from.y;
      if (!going) {
        if (Math.abs(dy) > 12 || dx < -8) from = null;
        else if (dx > 14 && dx > Math.abs(dy) * 1.8) going = true;
      }
      if (going) {
        e.preventDefault();
        el.style.transition = 'none';
        el.style.transform = `translate3d(${Math.max(0, dx)}px,0,0)`;
      }
    };
    const end = (e: TouchEvent) => {
      if (going && from) {
        const quick = dx / Math.max(1, e.timeStamp - from.t) > 0.55;
        if (dx > el.offsetWidth * 0.33 || (quick && dx > 40)) close.current();
        else {
          el.style.transition = 'transform .45s var(--snap)';
          el.style.transform = '';
        }
      }
      from = null;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);
  return ref;
}

/** The slide-over drawer that project and role dossiers share. */
export function Dossier({ id, label, code, facts, onClose, children }: DossierProps) {
  const body = useRef<HTMLDivElement>(null);
  const shown = useRef(id);
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    body.current?.focus({ preventScroll: true });
  }, [id]);
  const drawer = useSwipeAway(onClose);
  return (
    <Dialog label={label} onClose={onClose} className="dossier-dialog">
      <FloatingGlass bevel={12} thickness={22} blur={16} className="dossier" innerRef={drawer}>
        <div className="dossier-bar">
          <span><Scramble text={`[${code}]`} on="view" seconds={0.6} key={code} /></span>
          {facts.map((f) => <span key={f}>{f}</span>)}
          <button type="button" className="shut" data-autofocus data-cue="Close" aria-label="Close" onClick={onClose}><IconClose /></button>
        </div>
        <div className="dossier-body" ref={body} tabIndex={-1} key={id}><p className="dossier-facts">{facts.join(', ')}</p>{children}</div>
      </FloatingGlass>
    </Dialog>
  );
}

/** The mark that says where a statement comes from. */
export const Tag = ({ basis }: { basis: 'record' | 'note' }) => <span className={`tag ${basis}`}>{BASIS[basis]}</span>;

const W = 21.4;
const H = 9.4;
const OUTLINE = `M${-W / 2} ${-H / 2} H${W / 2 - 1.8} L${W / 2} ${-H / 2 + 1.8} V${H / 2} H${-W / 2} Z`;
/** A small sign for each kind of part, drawn in the left of its box. */
const SIGNS: Record<PartKind, string> = {
  client: 'M-1.3 -1.5 H1.3 V.7 H-1.3 Z M-.7 1.6 H.7',
  service: 'M-1.4 -1.4 H1.4 V1.4 H-1.4 Z M-.5 -.5 H.5 V.5 H-.5 Z',
  store: 'M-1.4 -1.5 H1.4 M-1.4 -.5 H1.4 M-1.4 .5 H1.4 M-1.4 1.5 H1.4',
  cache: 'M-1.4 1.5 V-1.5 M-.5 1.5 V-.3 M.4 1.5 V-1.5 M1.3 1.5 V.4',
  data: 'M-1.4 -1.4 H.4 L1.4 -.4 V1.4 H-1.4 Z',
  job: 'M-1.3 -1.4 L1.3 0 L-1.3 1.4 Z',
};

/** Wires run square, like a circuit drawing. */
const wire = (a: Part, b: Part) => {
  if (Math.abs(a.x - b.x) < 0.1) return `M${a.x} ${a.y} V${b.y}`;
  if (Math.abs(a.y - b.y) < 0.1) return `M${a.x} ${a.y} H${b.x}`;
  const mid = (a.x + b.x) / 2;
  return `M${a.x} ${a.y} H${mid} V${b.y} H${b.x}`;
};

/** A service and storage schematic. Requests run along the wires; pick a part to read about it. */
export function Schematic({ rfc, name }: { rfc: Rfc; name: string }) {
  const [picked, setPicked] = useState(rfc.parts.find((p) => p.kind === 'service')?.id ?? rfc.parts[0].id);
  const at = (id: string) => rfc.parts.find((p) => p.id === id)!;
  const part = at(picked);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <div className="arch rfc">
      <div className="board" data-scroll><svg viewBox="-2 0 103 60" role="group" aria-label={`${name} schematic`}>
        {rfc.zones.map((z) => (
          <g key={z.label} className="zone">
            <rect x={z.x} y={z.y} width={z.w} height={z.h} />
            <text x={z.x + 1.4} y={z.y + 3.4}>{z.label}</text>
          </g>
        ))}
        {rfc.wires.map(([a, b], i) => {
          const from = at(a);
          const to = at(b);
          const d = wire(from, to);
          const on = a === picked || b === picked;
          const id = `${uid}w${i}`;
          return (
            <g key={id} className={`wire${on ? ' on' : ''}${from.basis === 'note' || to.basis === 'note' ? ' note' : ''}`}>
              <path id={id} d={d} />
              {!motion.reduced && <rect className="packet" x="-.7" y="-.7" width="1.4" height="1.4">
                <animateMotion dur={`${2.1 + (i % 3) * 0.45}s`} begin={`-${(i * 0.53) % 2.2}s`} repeatCount="indefinite"><mpath href={`#${id}`} /></animateMotion>
              </rect>}
            </g>
          );
        })}
        {rfc.parts.map((p) => (
          <g key={p.id} className={`node ${p.basis}${p.id === picked ? ' on' : ''}`} transform={`translate(${p.x} ${p.y})`} role="button" tabIndex={0}
            aria-pressed={p.id === picked} aria-label={`${p.label}. ${BASIS[p.basis]}`} onClick={() => setPicked(p.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(p.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(p.id); } }}>
            <path className="box" d={OUTLINE} />
            <path className="sign" d={SIGNS[p.kind]} transform={`translate(${-W / 2 + 2.5} 0)`} />
            <text x={-W / 2 + 4.7} y=".8">{p.label}</text>
          </g>
        ))}
      </svg></div>
      <p className="arch-detail" aria-live="polite"><strong>{part.label} <Tag basis={part.basis} /></strong> {part.detail}</p>
    </div>
  );
}

/** Design records: the decision, why, and what it costs. */
export function Records({ records }: { records: DesignRecord[] }) {
  return (
    <ol className="records">
      {records.map((r, i) => (
        <li key={r.area}>
          <p className="record-top"><span>ADR-{String(i + 1).padStart(2, '0')}</span><span>{r.area}</span><Tag basis={r.basis} /></p>
          <h4>{r.decision}</h4>
          <dl>
            <div><dt>Context</dt><dd>{r.context}</dd></div>
            <div><dt>Cost</dt><dd>{r.cost}</dd></div>
          </dl>
        </li>
      ))}
    </ol>
  );
}
