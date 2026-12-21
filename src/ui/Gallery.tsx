import { motion } from 'framer-motion';
import { useState } from 'react';
import { copyText, saveFile } from '../lib/download';
import { baseName } from '../lib/format';
import { openSample } from '../lib/studio';
import { useStudio } from '../state/store';
import { Button, Icon, IconButton } from './controls';

export const SAMPLES = [
  { name: 'Orbit', file: 'samples/orbit.mp4', thumb: 'samples/orbit.jpg', kind: 'video' as const, meta: 'Video · 8 s loop · 960×540' },
  { name: 'Still life', file: 'samples/still-life.jpg', thumb: 'samples/still-life.jpg', kind: 'image' as const, meta: 'Image · 1200×800' },
  { name: 'Dunes', file: 'samples/dunes.jpg', thumb: 'samples/dunes.jpg', kind: 'image' as const, meta: 'Image · 1200×750' },
  { name: 'Corridor', file: 'samples/corridor.jpg', thumb: 'samples/corridor.jpg', kind: 'image' as const, meta: 'Image · 1000×1000' },
];

export function Gallery() {
  const gallery = useStudio((s) => s.gallery);
  const { removeSnapshot, toast, set } = useStudio();
  const [busy, setBusy] = useState<string | null>(null);
  const load = async (s: (typeof SAMPLES)[number]) => {
    setBusy(s.name);
    const ok = await openSample(s.file, s.name);
    setBusy(null);
    if (ok) location.hash = '#workspace';
  };
  return (
    <main className="mx-auto max-w-[1320px] px-[max(4vw,16px)] py-[clamp(32px,5vw,64px)]">
      <h1 className="m-0 text-[clamp(32px,4.4vw,52px)] font-semibold leading-[1.05] tracking-[-0.02em]">Gallery</h1>
      <p className="mt-3 max-w-[60ch] text-[17px] text-dim">Start from a sample, or come back to frames you saved with the camera button. Saved frames stay for this browser session.</p>

      <h2 className="mt-12 text-[18px] font-semibold">Samples</h2>
      <p className="mt-1 text-[13.5px] text-faint">Rendered scenes made for this studio.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SAMPLES.map((s, i) => (
          <motion.button key={s.name} type="button" onClick={() => load(s)}
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            className="group overflow-hidden rounded-xl bg-panel text-left hairline transition-shadow hover:shadow-[0_0_0_1px_rgba(255,255,255,0.25),0_20px_50px_-20px_rgba(255,255,255,0.18)]">
            <div className="relative aspect-[16/10] overflow-hidden bg-black">
              <img src={s.thumb} alt="" className="h-full w-full object-cover opacity-80 transition-all duration-500 group-hover:scale-[1.04] group-hover:opacity-100" />
              {s.kind === 'video' && <span className="absolute left-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white"><Icon name="play" size={12} /></span>}
              {busy === s.name && <span className="absolute inset-0 grid place-items-center bg-black/60 font-mono text-[13px]">loading…</span>}
            </div>
            <div className="p-3.5">
              <div className="text-[15px] font-medium text-ink">{s.name}</div>
              <div className="mt-0.5 font-mono text-[12px] text-faint">{s.meta}</div>
            </div>
          </motion.button>
        ))}
      </div>

      <h2 className="mt-14 text-[18px] font-semibold">Saved this session <span className="ml-1 font-mono text-[14px] font-normal text-faint">{gallery.length}</span></h2>
      {gallery.length === 0 ? (
        <div className="mt-4 flex flex-col items-start gap-4 rounded-xl bg-panel p-6 hairline sm:flex-row sm:items-center sm:justify-between">
          <pre aria-hidden="true" className="m-0 font-mono text-[12px] leading-[1.15] text-faint">{` _______\n|  ___  |\n| |   | |  no frames saved yet\n|_|___|_|`}</pre>
          <Button variant="outline" icon="camera" onClick={() => (location.hash = '#workspace')}>Open the workspace</Button>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {gallery.map((g) => (
            <motion.article key={g.id} layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="overflow-hidden rounded-xl bg-panel hairline">
              <div className="grid aspect-[16/10] place-items-center overflow-hidden bg-black">
                <img src={g.thumb} alt={`ASCII render of ${g.name}`} className="max-h-full max-w-full object-contain" />
              </div>
              <div className="flex items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <div className="truncate text-[14.5px] font-medium">{g.name}</div>
                  <div className="font-mono text-[12px] text-faint">{g.when} · {g.cols}×{g.rows}</div>
                </div>
                <div className="flex flex-none">
                  <IconButton icon="copy" label="Copy text" size={16} onClick={async () => toast((await copyText(g.text)) ? 'Copied to clipboard.' : 'Copy was blocked.', 'ok')} />
                  <IconButton icon="download" label="Save as TXT" size={16} onClick={async () => {
                    const r = await saveFile(`${baseName(g.name)}.txt`, g.text, 'text/plain');
                    if (r.outcome !== 'saved' && r.message) toast(r.message, r.outcome === 'declined' ? 'info' : 'error');
                  }} />
                  <IconButton icon="reset" label="Apply these settings" size={16} onClick={() => { set(g.settings); toast('Settings applied.', 'ok'); location.hash = '#workspace'; }} />
                  <IconButton icon="trash" label="Delete" size={16} onClick={() => removeSnapshot(g.id)} />
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </main>
  );
}
