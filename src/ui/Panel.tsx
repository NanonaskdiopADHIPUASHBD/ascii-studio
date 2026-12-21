import { useSyncExternalStore } from 'react';
import { CHARSETS, COLOR_MODES, DEFAULT_SETTINGS, PALETTES } from '../engine/charsets';
import type { CharsetId, ColorMode, Dither } from '../engine/types';
import { studio } from '../lib/studio';
import { useStudio } from '../state/store';
import { Chips, ColorField, IconButton, Section, SelectField, Slider, Toggle } from './controls';

const D = DEFAULT_SETTINGS;
const f2 = (v: number) => v.toFixed(2);
const pct = (v: number) => `${Math.round(v * 100)}%`;

function RampPreview() {
  const c = studio();
  useSyncExternalStore(c.subscribe, c.getStatus);
  const ramp = c.atlas?.ramp.join('') ?? '';
  return (
    <div className="mt-3 overflow-x-auto whitespace-pre rounded-md bg-black/60 px-2.5 py-2 font-mono text-[14px] leading-none text-ink hairline scroll-thin" title="Characters from least to most ink">
      {ramp}
    </div>
  );
}

export function Panel() {
  const s = useStudio((x) => x.settings);
  const set = useStudio((x) => x.set);
  const { undo, redo, reset, past, future } = useStudio();
  const c = studio();
  const kind = useSyncExternalStore(c.subscribe, () => c.getStatus().kind);
  const maxVideoCols = useStudio((x) => x.prefs.maxVideoCols);
  const maxCols = kind === 'video' ? maxVideoCols : 480;

  return (
    <aside className="flex min-h-0 flex-col overflow-hidden rounded-xl bg-panel hairline" aria-label="ASCII settings">
      <div className="flex items-center justify-between border-b border-line py-1.5 pl-4 pr-1.5">
        <h2 className="m-0 text-[14px] font-semibold text-ink">Adjust</h2>
        <div className="flex">
          <IconButton icon="undo" label="Undo" kbd="Ctrl+Z" onClick={undo} disabled={!past.length} size={16} />
          <IconButton icon="redo" label="Redo" kbd="Ctrl+Shift+Z" onClick={redo} disabled={!future.length} size={16} />
          <IconButton icon="reset" label="Reset all settings" onClick={reset} size={16} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-thin">
        <Section title="Characters">
          <Chips<CharsetId> label="Character set" value={s.charset} onChange={(charset) => set({ charset })}
            options={CHARSETS.map((c) => ({ id: c.id, label: c.label, sample: c.id === 'custom' ? s.customChars.trim() || 'type below' : c.chars.trim().slice(0, 14) }))} />
          <label htmlFor="custom-chars" className="mt-3 block text-[13px] text-dim">Custom characters</label>
          <input id="custom-chars" value={s.customChars} spellCheck={false} maxLength={200}
            onChange={(e) => set({ customChars: e.target.value, charset: 'custom' })}
            className="mt-1.5 h-10 w-full rounded-md bg-black/50 px-3 font-mono text-[16px] text-ink hairline outline-none focus:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.45)]"
            placeholder=" .:-=+*#%@" />
          <Toggle id="sort-density" label="Order by ink density" checked={s.sortByDensity} onChange={(sortByDensity) => set({ sortByDensity })}
            hint="Measure each glyph and map dark-to-light automatically. Turn off to use your typed order." />
          <RampPreview />
        </Section>

        <Section title="Resolution">
          <Slider id="columns" label="Density (columns)" value={Math.min(s.columns, maxCols)} min={20} max={maxCols} step={1} defaultValue={D.columns} onChange={(columns) => set({ columns })} />
          <Slider id="font-size" label="Font size" value={s.fontSize} min={4} max={32} step={0.5} defaultValue={D.fontSize} format={(v) => `${v}px`} onChange={(fontSize) => set({ fontSize })} />
          <Slider id="char-spacing" label="Character spacing" value={s.charSpacing} min={-2} max={10} step={0.25} defaultValue={D.charSpacing} format={(v) => `${v}px`} onChange={(charSpacing) => set({ charSpacing })} />
          <Slider id="line-height" label="Line spacing" value={s.lineHeight} min={0.6} max={2.2} step={0.05} defaultValue={D.lineHeight} format={f2} onChange={(lineHeight) => set({ lineHeight })} />
        </Section>

        <Section title="Tone">
          <Slider id="contrast" label="Contrast" value={s.contrast} min={0} max={3} step={0.01} defaultValue={D.contrast} format={f2} onChange={(contrast) => set({ contrast })} />
          <Slider id="brightness" label="Brightness" value={s.brightness} min={-1} max={1} step={0.01} defaultValue={D.brightness} format={(v) => (v > 0 ? '+' : '') + v.toFixed(2)} onChange={(brightness) => set({ brightness })} />
          <Slider id="gamma" label="Gamma" value={s.gamma} min={0.2} max={3} step={0.01} defaultValue={D.gamma} format={f2} onChange={(gamma) => set({ gamma })} />
          <Toggle id="invert" label="Invert" checked={s.invert} onChange={(invert) => set({ invert })} />
        </Section>

        <Section title="Detail">
          <Slider id="edges" label="Edge detection" value={s.edges} min={0} max={1} step={0.01} defaultValue={0} format={(v) => (v === 0 ? 'Off' : pct(v))} onChange={(edges) => set({ edges })} />
          <Toggle id="edge-strokes" label="Directional strokes  | / - \" checked={s.edgeStrokes} onChange={(edgeStrokes) => set({ edgeStrokes, edges: s.edges || 0.5 })}
            hint="Draw strong edges with line characters that follow their direction." />
          <SelectField<Dither> id="dither" label="Dithering" value={s.dither} onChange={(dither) => set({ dither })}
            options={[{ id: 'none', label: 'None' }, { id: 'floyd', label: 'Floyd–Steinberg' }, { id: 'atkinson', label: 'Atkinson' }, { id: 'bayer', label: 'Ordered (Bayer)' }]} />
          <Toggle id="smoothing" label="Image smoothing" checked={s.smoothing} onChange={(smoothing) => set({ smoothing })}
            hint="Average each cell's pixels. Off samples one pixel per cell for a crisper, aliased look." />
          <Slider id="glow" label="Glow" value={s.glow} min={0} max={1} step={0.01} defaultValue={D.glow} format={pct} onChange={(glow) => set({ glow })} />
        </Section>

        <Section title="Color">
          <div className="grid grid-cols-3 gap-1.5">
            {COLOR_MODES.map((m) => {
              const on = s.colorMode === m.id;
              const sw: Record<ColorMode, string> = {
                mono: s.fg, grayscale: 'linear-gradient(90deg,#222,#fff)', original: 'conic-gradient(#ff5f5f,#ffd35f,#5fff8f,#5fc8ff,#b35fff,#ff5f5f)',
                green: '#2bff6a', amber: '#ffae2b', palette: `linear-gradient(90deg,${s.palette.join(',')})`,
              };
              return (
                <button key={m.id} type="button" onClick={() => set({ colorMode: m.id })} aria-pressed={on}
                  className={`flex h-11 items-center gap-2 rounded-lg px-2.5 text-[12.5px] font-medium transition-all ${on ? 'bg-white/[0.09] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35)]' : 'text-dim hairline hover:text-ink'}`}>
                  <span className="h-3.5 w-3.5 flex-none rounded-full ring-1 ring-white/20" style={{ background: sw[m.id] }} />
                  {m.label}
                </button>
              );
            })}
          </div>
          <div className="mt-2">
            {s.colorMode === 'mono' && <ColorField id="fg" label="Character color" value={s.fg} onChange={(fg) => set({ fg })} />}
            <ColorField id="bg" label="Background" value={s.bg} onChange={(bg) => set({ bg })} />
            {s.colorMode === 'palette' && (
              <>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PALETTES.map((p) => (
                    <button key={p.name} type="button" onClick={() => set({ palette: p.stops.slice(), bg: p.name === 'Paper' ? '#f4f1ea' : s.bg === '#f4f1ea' ? '#000000' : s.bg })}
                      className="flex h-9 items-center gap-2 rounded-md px-2 text-[12.5px] text-dim hairline hover:text-ink">
                      <span className="h-3 w-8 rounded-sm" style={{ background: `linear-gradient(90deg,${p.stops.join(',')})` }} />{p.name}
                    </button>
                  ))}
                </div>
                {s.palette.map((c, i) => (
                  <ColorField key={i} id={`stop-${i}`} label={i === 0 ? 'Shadows' : i === s.palette.length - 1 ? 'Highlights' : `Midtone ${i}`} value={c}
                    onChange={(v) => { const p = s.palette.slice(); p[i] = v; set({ palette: p }); }} />
                ))}
              </>
            )}
          </div>
        </Section>

        <Section title="Motion">
          <Toggle id="animate" label="Animation effects" checked={s.animate} onChange={(animate) => set({ animate })} />
          <div className={s.animate ? '' : 'pointer-events-none opacity-40'}>
            <Slider id="intensity" label="Intensity" value={s.intensity} min={0} max={1} step={0.01} defaultValue={D.intensity} format={pct} onChange={(intensity) => set({ intensity })} />
            <Toggle id="flicker" label="Character flicker" checked={s.flicker} onChange={(flicker) => set({ flicker })} />
            <Toggle id="reveal" label="Reveal and morph transitions" checked={s.reveal} onChange={(reveal) => set({ reveal })} />
            <Toggle id="lens" label="Cursor lens" checked={s.lens} onChange={(lens) => set({ lens })} />
            <button type="button" className="mt-1 h-10 text-[13px] text-dim underline decoration-white/20 underline-offset-4 hover:text-ink" onClick={() => c.startReveal()}>
              Replay reveal
            </button>
          </div>
        </Section>
      </div>
    </aside>
  );
}
