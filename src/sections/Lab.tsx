import { StageType } from '../glass/StageType';
import { Glass } from '../glass/Glass';
import { Index, Kinetic } from '../ui/Kinetic';
import { Fader } from '../ui/Fader';
import { VizCanvas } from '../ui/VizCanvas';
import { createRefraction } from '../viz/projects';
import { useOptics } from '../ui/useOptics';
import { useSignal } from '../ui/useSignal';
import { OPTICS_DEFAULTS, setOptics, type Optics } from '../engine/optics';
import { setSignal, SIGNALS, type SignalId } from '../engine/theme';
import { play } from '../engine/sound';
import { Chaos } from './Chaos';
import { Actuator } from './Actuator';

/** Real indices of refraction. Dispersion is scaled for effect, in the right order. */
const MATERIALS: { name: string; ior: number; dispersion: number; frost: number }[] = [
  { name: 'Water', ior: 1.33, dispersion: 0.25, frost: 3 },
  { name: 'Quartz', ior: 1.52, dispersion: 0.6, frost: 7 },
  { name: 'Sapphire', ior: 1.77, dispersion: 0.5, frost: 2 },
  { name: 'Diamond', ior: 2.42, dispersion: 1.2, frost: 0 },
];

export function Lab() {
  const o = useOptics();
  const signal = useSignal();
  const set = (key: keyof Optics) => (v: number) => setOptics({ [key]: v });
  const same = (m: (typeof MATERIALS)[number]) => m.ior === o.ior && m.dispersion === o.dispersion && m.frost === o.frost;
  const material = MATERIALS.find(same)?.name ?? 'Custom';
  return (
    <section id="lab" className="lab">
      <header className="head">
        <Index n="04" label="Calibration" />
        <Kinetic before="Change the glass this whole site is" accent="made of" after="." />
        <p>These faders set the real constants in the renderer. The frame and every slab on the page follow.</p>
      </header>
      <div className="bench">
        <div className="bench-type"><StageType text="BEND" fit /></div>
        <div className="bench-type low"><StageType text="LIGHT" fit delay={0.12} /></div>
        <Glass className="bench-slab" cut={[0, 54, 0, 54]} bevel={34} thickness={110} frost={0.5} body={0.86}><span className="sr">A flat test slab of the same glass, lying over the words</span></Glass>
      </div>

      <div className="unit-04" role="group" aria-label="Optical calibration module">
        <i className="screw c1" aria-hidden="true" /><i className="screw c2" aria-hidden="true" /><i className="screw c3" aria-hidden="true" /><i className="screw c4" aria-hidden="true" />
        <div className="plate-top"><b>The glass</b><span>Optical calibration module</span><span>Bengaluru</span></div>

        <div className="screen" data-inspect>
          <VizCanvas create={createRefraction} label={`Rays passing through a lens with index ${o.ior.toFixed(2)}, splitting into red, green and blue`} />
          <dl>
            <div><dt>Material</dt><dd>{material}</dd></div>
            <div><dt>Index</dt><dd>{o.ior.toFixed(2)}</dd></div>
            <div><dt>Face reflection</dt><dd>{(((o.ior - 1) / (o.ior + 1)) ** 2 * 100).toFixed(1)}%</dd></div>
          </dl>
        </div>

        <div className="faders">
          <Fader id="ior" code="IDX" label="Index of refraction" min={1} max={2.6} step={0.01} value={o.ior} onChange={set('ior')} format={(v) => v.toFixed(2)} />
          <Fader id="dispersion" code="DSP" label="Chromatic dispersion" min={0} max={1.5} step={0.01} value={o.dispersion} onChange={set('dispersion')} format={(v) => v.toFixed(2)} />
          <Fader id="frost" code="FRS" label="Frost blur" min={0} max={40} step={1} value={o.frost} onChange={set('frost')} format={(v) => `${v} px`} />
          <Fader id="specular" code="SPC" label="Specular intensity" min={0} max={2} step={0.01} value={o.specular} onChange={set('specular')} format={(v) => v.toFixed(2)} />
          <Fader id="flow" code="FLW" label="Shader flow speed" min={0} max={4} step={0.05} value={o.flow} onChange={set('flow')} format={(v) => `${v.toFixed(2)}×`} />
        </div>

        <div className="pads" role="group" aria-label="Materials">
          {MATERIALS.map((m) => (
            <button key={m.name} type="button" aria-pressed={same(m)} onClick={() => { play('move'); setOptics({ ior: m.ior, dispersion: m.dispersion, frost: m.frost }); }}>
              <span>{m.name}</span><small>{m.ior.toFixed(2)}</small>
            </button>
          ))}
        </div>

        <div className="switches">
          <div role="group" aria-label="Signal colour">
            {(Object.keys(SIGNALS) as SignalId[]).map((id) => (
              <button key={id} type="button" className="lamp" aria-pressed={signal === id} style={{ background: SIGNALS[id].hex }} onClick={() => { play('move'); setSignal(id); }}><span>{SIGNALS[id].label}</span></button>
            ))}
          </div>
          <button type="button" aria-pressed={o.debug} onClick={() => setOptics({ debug: !o.debug })}><span>Show surface normals</span></button>
          <button type="button" onClick={() => setOptics({ ...OPTICS_DEFAULTS, ambient: o.ambient })}><span>Reset</span></button>
        </div>
      </div>

      <Chaos />
      <Actuator />
    </section>
  );
}
