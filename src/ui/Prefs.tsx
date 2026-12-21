import type { ReactNode } from 'react';
import { useStudio } from '../state/store';
import { Button, SelectField, Slider, Toggle } from './controls';

function Card({ title, desc, children }: { title: string; desc: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-b border-line py-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] md:gap-10">
      <div>
        <h2 className="m-0 text-[17px] font-semibold">{title}</h2>
        <p className="mt-1 max-w-[42ch] text-[14px] text-dim">{desc}</p>
      </div>
      <div className="rounded-xl bg-panel px-4 py-2 hairline">{children}</div>
    </section>
  );
}

export function Prefs() {
  const { prefs, setPrefs, settings, set, reset, clearSession, toast } = useStudio();
  return (
    <main className="mx-auto max-w-[1080px] px-[max(4vw,16px)] py-[clamp(32px,5vw,64px)]">
      <h1 className="m-0 text-[clamp(32px,4.4vw,52px)] font-semibold leading-[1.05] tracking-[-0.02em]">Settings</h1>
      <p className="mt-3 text-[17px] text-dim">Preferences for this studio. They are kept for this browser session.</p>
      <div className="mt-6">
        <Card title="Performance" desc="Lower these on slower devices or for 4K video. The renderer cost stays flat; conversion grows with the number of characters.">
          <Slider id="p-maxcols" label="Maximum columns for video" value={prefs.maxVideoCols} min={60} max={480} step={10} defaultValue={240} onChange={(maxVideoCols) => setPrefs({ maxVideoCols })} />
          <SelectField id="p-dpr" label="Render resolution" value={String(prefs.dprCap)} onChange={(v) => setPrefs({ dprCap: parseFloat(v) })}
            options={[{ id: '1', label: 'Standard (1×)' }, { id: '1.5', label: 'Sharp (1.5×)' }, { id: '2', label: 'Retina (2×)' }, { id: '3', label: 'Maximum (3×)' }]} />
          <Toggle id="p-worker" label="Convert in a Web Worker" checked={prefs.useWorker} onChange={(useWorker) => setPrefs({ useWorker })}
            hint="Keeps the interface responsive during heavy conversion. Turn off to convert on the main thread, which removes up to one frame of latency." />
        </Card>
        <Card title="Interface" desc="How the studio looks and moves.">
          <Toggle id="p-anim" label="Animation effects" checked={settings.animate} onChange={(animate) => set({ animate })} />
          <Slider id="p-int" label="Animation intensity" value={settings.intensity} min={0} max={1} step={0.01} defaultValue={0.5} format={(v) => `${Math.round(v * 100)}%`} onChange={(intensity) => set({ intensity })} />
          <Toggle id="p-grain" label="Film grain overlay" checked={prefs.grain} onChange={(grain) => setPrefs({ grain })} />
          <Toggle id="p-stats" label="Show performance figures" checked={prefs.stats} onChange={(stats) => setPrefs({ stats })} />
          <Toggle id="p-autoplay" label="Open the sample clip on start" checked={prefs.autoplaySample} onChange={(autoplaySample) => setPrefs({ autoplaySample })} />
        </Card>
        <Card title="Session" desc="Settings and saved frames live in this tab’s session storage only.">
          <div className="flex flex-wrap gap-2 py-2">
            <Button variant="outline" icon="reset" onClick={() => { reset(); toast('ASCII settings reset.', 'ok'); }}>Reset ASCII settings</Button>
            <Button variant="danger" icon="trash" onClick={() => { clearSession(); toast('Session data cleared.', 'ok'); }}>Clear session data</Button>
          </div>
        </Card>
      </div>
    </main>
  );
}
