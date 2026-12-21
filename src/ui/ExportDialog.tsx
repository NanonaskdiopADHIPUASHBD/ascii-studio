import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { computeLayout } from '../engine/controller';
import {
  exportPNG, exportSVG, exportTXT, exportVideo, outputSize, probeFps, videoSupport,
  type ExportOptions, type ImageFormat, type Progress, type VideoFormat,
} from '../engine/exporters';
import { copyText, saveFile } from '../lib/download';
import { baseName, fmtBytes } from '../lib/format';
import { studio } from '../lib/studio';
import { useStudio } from '../state/store';
import { Button, ColorField, Icon, IconButton, Segmented, SelectField, Toggle } from './controls';
import { useStatus } from './Workspace';

type Format = ImageFormat | VideoFormat;
type Phase = { k: 'idle' } | { k: 'working'; p: Progress; started: number } | { k: 'done'; blob: Blob | string; name: string; mime: string; note?: string; saved: string } | { k: 'error'; msg: string };

const FORMAT_INFO: Record<Format, { label: string; desc: string }> = {
  png: { label: 'PNG', desc: 'Raster image of the current frame' },
  svg: { label: 'SVG', desc: 'Vector text, scales to any size' },
  txt: { label: 'TXT', desc: 'Plain characters for code and chat' },
  webm: { label: 'WebM', desc: 'Full clip, VP9 or VP8' },
  mp4: { label: 'MP4', desc: 'Full clip, H.264' },
};

export function ExportDialog() {
  const open = useStudio((s) => s.exportOpen);
  const setOpen = useStudio((s) => s.setExportOpen);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-3 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="export-title"
            initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="max-h-[calc(100dvh-24px)] w-full max-w-[760px] overflow-y-auto rounded-xl bg-panel shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_120px_-20px_rgba(0,0,0,0.9)] scroll-thin">
            <ExportBody onClose={() => setOpen(false)} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ExportBody({ onClose }: { onClose: () => void }) {
  const c = studio();
  const st = useStatus();
  const s = useStudio((x) => x.settings);
  const toast = useStudio((x) => x.toast);
  const isVideo = st.kind === 'video';
  const [format, setFormat] = useState<Format>(isVideo ? 'webm' : 'png');
  const [scale, setScale] = useState(2);
  const [fps, setFps] = useState<number>(30);
  const [bg, setBg] = useState(s.bg);
  const [transparent, setTransparent] = useState(false);
  const [charOn, setCharOn] = useState(false);
  const [charColor, setCharColor] = useState(s.colorMode === 'mono' ? s.fg : '#f2f2f2');
  const [quality, setQuality] = useState<ExportOptions['quality']>('high');
  const [audio, setAudio] = useState(true);
  const [support, setSupport] = useState<{ webm: boolean; mp4: boolean; webcodecs: boolean } | null>(null);
  const [phase, setPhase] = useState<Phase>({ k: 'idle' });
  const abort = useRef<AbortController | null>(null);

  useEffect(() => { videoSupport().then(setSupport); }, []);
  useEffect(() => () => abort.current?.abort(), []);
  const [srcFps, setSrcFps] = useState<number | null>(null);
  useEffect(() => {
    if (!isVideo || !c.file) return;
    let live = true;
    probeFps(c.file).then((f) => {
      const v = f ?? (st.sourceFps || null);
      if (!live || !v) return;
      setSrcFps(v);
      setFps([12, 15, 24, 25, 30, 50, 60].reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), 30));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVideo, c]);

  const video = format === 'webm' || format === 'mp4';
  const layout = useMemo(() => (c.atlas && st.hasMedia ? computeLayout(s, c.atlas, st.mediaW, st.mediaH, isVideo ? c.maxVideoCols : 480) : null), [s, st.mediaW, st.mediaH, st.hasMedia, isVideo, c]);
  const size = layout ? outputSize(layout, scale, video) : null;
  const frames = Math.round(st.duration * fps);
  const opts: ExportOptions = { scale, fps, bg, transparent: transparent && !video, charColor: charOn ? charColor : null, quality, audio };
  const name = baseName(st.name);
  const formats: Format[] = isVideo ? ['webm', 'mp4', 'png', 'svg', 'txt'] : ['png', 'svg', 'txt'];
  const unsupported = video && support && !support[format as VideoFormat];

  const finish = async (blob: Blob | string, file: string, mime: string, note?: string) => {
    const r = await saveFile(file, blob, mime);
    setPhase({ k: 'done', blob, name: file, mime, note, saved: r.outcome === 'saved' ? 'Saved' : r.message || 'Not saved' });
  };

  const run = async () => {
    try {
      if (format === 'txt') return finish(exportTXT(c, opts), `${name}.txt`, 'text/plain');
      if (format === 'svg') return finish(exportSVG(c, opts), `${name}.svg`, 'image/svg+xml');
      if (format === 'png') {
        setPhase({ k: 'working', p: { done: 0, total: 1, ratio: 0.5, stage: 'Rendering' }, started: performance.now() });
        const blob = await exportPNG(c, opts);
        return finish(blob, `${name}.png`, 'image/png');
      }
      const ac = new AbortController();
      abort.current = ac;
      c.pause();
      const started = performance.now();
      setPhase({ k: 'working', p: { done: 0, total: frames, ratio: 0, stage: 'Preparing' }, started });
      let lastUi = 0;
      const { blob, note } = await exportVideo(c, format, opts, (p) => {
        const now = performance.now();
        if (now - lastUi > 80 || p.ratio >= 1) { lastUi = now; setPhase({ k: 'working', p, started }); }
      }, ac.signal);
      abort.current = null;
      await finish(blob, `${name}.${format}`, blob.type, note);
    } catch (e) {
      if ((e as Error).name === 'AbortError' || /cancel/i.test((e as Error).message)) { setPhase({ k: 'idle' }); toast('Export cancelled.'); return; }
      setPhase({ k: 'error', msg: (e as Error).message || 'Export failed.' });
    }
  };

  const copy = async () => {
    const text = format === 'svg' ? exportSVG(c, opts) : exportTXT(c, opts);
    toast((await copyText(text)) ? `${format.toUpperCase()} copied to clipboard.` : 'Copy was blocked by the browser.', 'ok');
  };

  return (
    <div>
      <div className="flex items-center justify-between border-b border-line py-2 pl-5 pr-2">
        <h2 id="export-title" className="m-0 text-[16px] font-semibold">Export</h2>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </div>

      <AnimatePresence mode="wait">
        {phase.k === 'working' ? (
          <motion.div key="work" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-6 sm:p-8">
            <ProgressView phase={phase} onCancel={() => abort.current?.abort()} cancellable={video} />
          </motion.div>
        ) : phase.k === 'done' ? (
          <motion.div key="done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-white text-black shadow-[0_0_30px_-4px_rgba(255,255,255,0.6)]"><Icon name="check" size={20} /></span>
              <div className="min-w-0">
                <div className="text-[17px] font-medium">{phase.name}</div>
                <div className="mt-0.5 font-mono text-[13px] text-dim">
                  {typeof phase.blob === 'string' ? `${phase.blob.length.toLocaleString()} characters` : fmtBytes(phase.blob.size)} · {phase.saved}
                </div>
                {phase.note && <div className="mt-2 text-[13.5px] text-dim">{phase.note}</div>}
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant="primary" icon="download" onClick={() => finish(phase.blob, phase.name, phase.mime, phase.note)}>Save again</Button>
              {typeof phase.blob === 'string' && <Button variant="outline" icon="copy" onClick={async () => toast((await copyText(phase.blob as string)) ? 'Copied.' : 'Copy was blocked.', 'ok')}>Copy</Button>}
              <Button variant="ghost" onClick={() => setPhase({ k: 'idle' })}>Export another</Button>
              <Button variant="ghost" onClick={onClose}>Close</Button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid gap-6 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <div className="text-[13px] text-dim">Format</div>
              <div className="mt-2 grid gap-1.5">
                {formats.map((f) => {
                  const on = f === format;
                  const na = (f === 'webm' || f === 'mp4') && support && !support[f];
                  return (
                    <button key={f} type="button" onClick={() => setFormat(f)} aria-pressed={on}
                      className={`flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 text-left transition-all ${on ? 'bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.4)]' : 'hairline hover:bg-white/[0.03]'}`}>
                      <span>
                        <span className="text-[14px] font-medium text-ink">{FORMAT_INFO[f].label}</span>
                        <span className="ml-2 text-[13px] text-faint">{f === 'png' || f === 'svg' || f === 'txt' ? (isVideo ? 'Current frame. ' : '') : ''}{FORMAT_INFO[f].desc}</span>
                      </span>
                      {na && <span className="whitespace-nowrap text-[12px] text-[#ff9c9c]">not in this browser</span>}
                    </button>
                  );
                })}
              </div>
              {size && format !== 'txt' && (
                <div className="mt-4 rounded-lg bg-black/50 p-3 font-mono text-[12.5px] leading-relaxed text-dim hairline">
                  <div>output <span className="text-ink">{size.w} × {size.h}</span> px</div>
                  <div>grid <span className="text-ink">{layout!.cols} × {layout!.rows}</span> characters</div>
                  {video && <div>frames <span className="text-ink">{frames.toLocaleString()}</span> at {fps} fps</div>}
                  {video && support && <div>encoder <span className="text-ink">{support.webcodecs ? 'WebCodecs, frame-accurate' : 'MediaRecorder, real time'}</span></div>}
                </div>
              )}
            </div>
            <div>
              {format !== 'txt' && (
                <>
                  <div className="text-[13px] text-dim">Resolution</div>
                  <div className="mt-2">
                    <Segmented label="Resolution" value={String(scale)} onChange={(v) => setScale(parseFloat(v))}
                      options={['0.5', '1', '2', '3', '4'].map((x) => ({ id: x, label: `${x}×` }))} />
                  </div>
                </>
              )}
              {video && (
                <>
                  <SelectField id="ex-fps" label="Frame rate" value={String(fps)} onChange={(v) => setFps(parseFloat(v))}
                    options={[12, 15, 24, 25, 30, 50, 60].map((v) => ({ id: String(v), label: `${v} fps${srcFps && Math.abs(v - srcFps) < 0.6 ? ' (source)' : ''}` }))} />
                  <SelectField<ExportOptions['quality']> id="ex-q" label="Quality" value={quality} onChange={setQuality}
                    options={[{ id: 'medium', label: 'Medium' }, { id: 'high', label: 'High' }, { id: 'max', label: 'Maximum' }]} />
                  <Toggle id="ex-audio" label="Keep original audio" checked={audio} onChange={setAudio} />
                </>
              )}
              {format !== 'txt' && (
                <>
                  <ColorField id="ex-bg" label="Background color" value={bg} onChange={setBg} />
                  {!video && <Toggle id="ex-transparent" label="Transparent background" checked={transparent} onChange={setTransparent} />}
                  <Toggle id="ex-char" label="Override character color" checked={charOn} onChange={setCharOn} />
                  {charOn && <ColorField id="ex-charcolor" label="Character color" value={charColor} onChange={setCharColor} />}
                </>
              )}
              {phase.k === 'error' && <div role="alert" className="mt-3 rounded-lg bg-[#ff5c5c]/10 p-3 text-[13.5px] text-[#ffb0b0]">{phase.msg}</div>}
              {unsupported && <div className="mt-3 text-[13px] text-[#ffb0b0]">This browser can’t encode {format.toUpperCase()}. Try {format === 'mp4' ? 'WebM' : 'MP4'} or a Chromium-based browser.</div>}
              <div className="mt-5 flex flex-wrap gap-2">
                <Button variant="primary" icon="download" onClick={run} disabled={!st.hasMedia || !!unsupported} className="flex-1">
                  {video ? `Export ${format.toUpperCase()}` : `Save ${format.toUpperCase()}`}
                </Button>
                {(format === 'txt' || format === 'svg') && <Button variant="outline" icon="copy" onClick={copy}>Copy</Button>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ProgressView({ phase, onCancel, cancellable }: { phase: Extract<Phase, { k: 'working' }>; onCancel: () => void; cancellable: boolean }) {
  const { p, started } = phase;
  const [now, setNow] = useState(performance.now());
  useEffect(() => { const t = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(t); }, []);
  const ratio = Math.max(0, Math.min(1, p.ratio));
  const W = 32;
  const filled = Math.round(ratio * W);
  const elapsed = (now - started) / 1000;
  const eta = ratio > 0.02 ? (elapsed / ratio) * (1 - ratio) : null;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <div className="text-[15px] font-medium">{p.stage}<span className="caret">_</span></div>
        <div className="font-mono text-[28px] tabular-nums text-white text-glow">{Math.round(ratio * 100)}%</div>
      </div>
      <div className="mt-4 overflow-hidden whitespace-pre font-mono text-[clamp(13px,2.6vw,18px)] leading-none text-white" aria-hidden="true">
        [{'█'.repeat(filled)}<span className="text-white/20">{'░'.repeat(W - filled)}</span>]
      </div>
      <div className="relative mt-4 h-[3px] overflow-hidden rounded bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
        <motion.div className="absolute inset-y-0 left-0 bg-white shadow-[0_0_12px_white]" animate={{ width: `${ratio * 100}%` }} transition={{ ease: 'linear', duration: 0.2 }} />
      </div>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 font-mono text-[12.5px] text-dim">
        {p.total > 1 && <span>frames {p.done.toLocaleString()} / {p.total.toLocaleString()}</span>}
        <span>elapsed {elapsed.toFixed(1)}s</span>
        {eta !== null && <span>remaining ~{eta.toFixed(0)}s</span>}
      </div>
      {cancellable && <div className="mt-6"><Button variant="outline" onClick={onCancel}>Cancel</Button></div>}
    </div>
  );
}
