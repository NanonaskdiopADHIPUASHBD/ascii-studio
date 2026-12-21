import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { snapshotOf } from '../engine/exporters';
import { fmtBytes, fmtTime, localStamp } from '../lib/format';
import { openFile, pickFile, studio } from '../lib/studio';
import { useStudio, type ViewMode } from '../state/store';
import { Button, Icon, IconButton, Segmented } from './controls';
import { Dropzone } from './Hero';
import { Panel } from './Panel';

export function useStatus() {
  const c = studio();
  return useSyncExternalStore(c.subscribe, c.getStatus);
}

export const VIEW_OPTIONS: { id: ViewMode; label: string; icon: string; kbd: string }[] = [
  { id: 'ascii', label: 'ASCII', icon: 'grid', kbd: '1' },
  { id: 'split', label: 'Split', icon: 'split', kbd: '2' },
  { id: 'original', label: 'Original', icon: 'eye', kbd: '3' },
];

export function saveSnapshot() {
  const c = studio();
  const st = useStudio.getState();
  if (!c.getStatus().hasMedia) return st.toast('Load an image or video first.', 'info');
  try {
    const snap = snapshotOf(c, 420);
    st.addSnapshot({
      id: Math.random().toString(36).slice(2), name: c.getStatus().name || 'Untitled', when: localStamp(),
      text: snap.text, thumb: snap.thumb, cols: snap.cols, rows: snap.rows, settings: st.settings,
    });
    st.toast('Saved to Gallery for this session.', 'ok');
  } catch (e) {
    st.toast((e as Error).message, 'error');
  }
}

let pseudoFs: ((v: boolean) => void) | null = null;
export function toggleFullscreen() {
  const el = document.getElementById('preview-card');
  if (!el) return;
  if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
  const req = el.requestFullscreen?.bind(el);
  if (req) req().catch(() => pseudoFs?.(true));
  else pseudoFs?.(true);
}

export function Workspace() {
  return (
    <section id="workspace" className="relative bg-coal" aria-label="Workspace">
      <div className="mx-auto grid max-w-[1680px] gap-3 p-[max(0.75vw,10px)] lg:h-[calc(100dvh-56px)] lg:min-h-[640px] lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
        <PreviewCard />
        <Panel />
      </div>
    </section>
  );
}

function PreviewCard() {
  const st = useStatus();
  const [pseudo, setPseudo] = useState(false);
  const [fs, setFs] = useState(false);
  useEffect(() => {
    pseudoFs = setPseudo;
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setPseudo(false);
    window.addEventListener('keydown', esc);
    return () => { pseudoFs = null; document.removeEventListener('fullscreenchange', on); window.removeEventListener('keydown', esc); };
  }, []);
  const full = fs || pseudo;
  return (
    <div id="preview-card"
      className={`flex min-h-0 flex-col overflow-hidden bg-panel hairline ${pseudo ? 'fixed inset-0 z-[60] rounded-none' : 'rounded-xl'} ${full ? 'h-full' : ''}`}>
      <Toolbar full={full} onExitPseudo={() => setPseudo(false)} pseudo={pseudo} />
      <Stage full={full} />
      {st.kind === 'video' && <PlaybackBar />}
      <StatusLine />
    </div>
  );
}

function Toolbar({ full, pseudo, onExitPseudo }: { full: boolean; pseudo: boolean; onExitPseudo: () => void }) {
  const st = useStatus();
  const c = studio();
  const viewMode = useStudio((s) => s.viewMode);
  const setViewMode = useStudio((s) => s.setViewMode);
  const setExportOpen = useStudio((s) => s.setExportOpen);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line px-2.5 py-2">
      <div className="order-1 flex min-w-0 flex-1 basis-[160px] items-center gap-2.5 pl-1">
        <span className="grid h-8 w-8 flex-none place-items-center rounded-md bg-white/[0.05] text-dim hairline">
          <Icon name={st.kind === 'video' ? 'film' : 'image'} size={16} />
        </span>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[13.5px] font-medium text-ink">{st.hasMedia ? st.name : 'No media loaded'}</div>
          <div className="truncate font-mono text-[12px] text-faint">
            {st.hasMedia ? `${st.mediaW}×${st.mediaH}${st.bytes ? ' · ' + fmtBytes(st.bytes) : ''}${st.kind === 'video' ? ' · ' + fmtTime(st.duration) : ''}` : 'Drop a file to begin'}
          </div>
        </div>
      </div>
      <div className="order-3 w-full sm:order-2 sm:w-[260px]">
        <Segmented label="Preview mode" size="sm" value={viewMode} onChange={setViewMode} options={VIEW_OPTIONS} />
      </div>
      <div className="order-4 flex items-center rounded-lg bg-white/[0.03] hairline sm:order-3">
        <IconButton icon="minus" label="Zoom out" kbd="−" onClick={() => c.zoomBy(1 / 1.25)} disabled={!st.hasMedia} size={16} />
        <button type="button" onClick={() => c.fit()} title="Fit to view (0)" disabled={!st.hasMedia}
          className="h-10 w-[58px] font-mono text-[12.5px] text-ink tabular-nums hover:text-white disabled:opacity-40">
          {st.fit ? 'Fit' : `${Math.round(st.zoom * 100)}%`}
        </button>
        <IconButton icon="plus" label="Zoom in" kbd="+" onClick={() => c.zoomBy(1.25)} disabled={!st.hasMedia} size={16} />
      </div>
      <div className="order-5 flex items-center gap-0.5 sm:order-4">
        <IconButton icon={full ? 'fit' : 'full'} label={full ? 'Exit fullscreen' : 'Fullscreen'} kbd="F"
          onClick={() => (pseudo ? onExitPseudo() : toggleFullscreen())} />
        <IconButton icon="camera" label="Save snapshot to Gallery" kbd="S" onClick={saveSnapshot} disabled={!st.hasMedia} />
        <IconButton icon="upload" label="Open another file" kbd="U" onClick={() => pickFile()} />
        <IconButton icon="close" label="Remove media" onClick={() => c.remove()} disabled={!st.hasMedia} />
      </div>
      <Button variant="primary" icon="download" onClick={() => setExportOpen(true)} disabled={!st.hasMedia} className="order-2 h-9 sm:order-5" title="Export (E)">Export</Button>
    </div>
  );
}

function Stage({ full }: { full: boolean }) {
  const c = studio();
  const st = useStatus();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clipRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const { viewMode, split, setSplit, setViewMode } = useStudio();
  const s = useStudio((x) => x.settings);
  const [fading, setFading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    c.attach(canvasRef.current!);
    const el = stageRef.current!;
    const ro = new ResizeObserver(() => c.setViewport(el.clientWidth, el.clientHeight));
    ro.observe(el);
    c.setViewport(el.clientWidth, el.clientHeight);
    return () => { ro.disconnect(); c.pause(); c.detach(); };
  }, [c]);

  // place the original media element under the same transform as the ASCII canvas
  useEffect(() => {
    const box = boxRef.current!;
    const apply = () => {
      const v = c.getView();
      box.style.transform = `translate(${-v.offsetX * v.zoom}px, ${-v.offsetY * v.zoom}px)`;
      box.style.width = `${v.width * v.zoom}px`;
      box.style.height = `${v.height * v.zoom}px`;
    };
    apply();
    const off = c.subscribeView(apply);
    return () => { off(); };
  }, [c]);

  useEffect(() => {
    const box = boxRef.current!;
    const el = c.el;
    if (!el) { box.replaceChildren(); return; }
    Object.assign(el.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'fill', pointerEvents: 'none', userSelect: 'none', maxWidth: 'none' });
    el.setAttribute('draggable', 'false');
    el.setAttribute('aria-hidden', 'true');
    box.replaceChildren(el);
    if (st.revealKey && s.animate && s.reveal && viewMode === 'ascii') {
      setFading(true);
      const t = setTimeout(() => setFading(false), 60);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, st.revealKey]);

  const revealMs = 700 + 900 * s.intensity;
  const showOriginal = viewMode !== 'ascii' || fading;
  const clip = viewMode === 'split' ? `inset(0 ${100 - split}% 0 0)` : 'none';

  // pointer: pan, split drag, pinch, lens
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const mode = useRef<'pan' | 'split' | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (!st.hasMedia) return;
    const r = stageRef.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (viewMode === 'split' && Math.abs(x - (split / 100) * r.width) < 22) mode.current = 'split';
    else mode.current = 'pan';
  };
  const onMove = (e: React.PointerEvent) => {
    const r = stageRef.current!.getBoundingClientRect();
    c.setMouse(e.clientX - r.left, e.clientY - r.top, true);
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d0 = Math.hypot(a.x - b.x, a.y - b.y);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a2, b2] = [...pointers.current.values()];
      const d1 = Math.hypot(a2.x - b2.x, a2.y - b2.y);
      if (d0 > 0) c.zoomBy(d1 / d0, (a2.x + b2.x) / 2 - r.left, (a2.y + b2.y) / 2 - r.top);
      return;
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (mode.current === 'split') setSplit(((e.clientX - r.left) / r.width) * 100);
    else if (mode.current === 'pan') c.pan(e.clientX - prev.x, e.clientY - prev.y);
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (!pointers.current.size) mode.current = null;
  };
  useEffect(() => {
    const el = stageRef.current!;
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !c.getStatus().hasMedia) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      c.zoomBy(Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [c]);

  return (
    <div ref={stageRef}
      className={`stage-grid relative min-h-[260px] touch-none select-none overflow-hidden ${full ? 'flex-1' : 'h-[min(64vh,600px)] lg:h-auto lg:flex-1'} ${st.hasMedia ? (viewMode === 'split' ? 'cursor-ew-resize' : 'cursor-grab active:cursor-grabbing') : ''}`}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => { setHover(false); c.setMouse(-1e4, -1e4, false); }}
      onDoubleClick={() => (c.getStatus().fit ? c.setZoom(1) : c.fit())}
      onDragEnter={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false); }}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) openFile(f); }}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="ASCII preview" role="img" />
      <div ref={clipRef} className="pointer-events-none absolute inset-0"
        style={{ clipPath: clip, opacity: showOriginal && st.hasMedia ? 1 : 0, transition: fading ? 'none' : `opacity ${viewMode === 'ascii' ? revealMs * 0.9 : 250}ms cubic-bezier(.3,.7,.2,1)` }}>
        <div ref={boxRef} className="absolute left-0 top-0 origin-top-left" style={{ background: s.bg }} />
      </div>

      {st.hasMedia && viewMode === 'split' && (
        <div className="pointer-events-none absolute inset-y-0 z-10" style={{ left: `${split}%` }}>
          <div className="absolute inset-y-0 -ml-px w-px bg-white shadow-[0_0_14px_rgba(255,255,255,0.9)]" />
          <div className="absolute top-1/2 -ml-[18px] -mt-[18px] grid h-9 w-9 place-items-center rounded-full bg-white text-black shadow-[0_0_24px_rgba(255,255,255,0.6)]">
            <Icon name="split" size={16} />
          </div>
          <span className="absolute top-3 right-3 whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 font-mono text-[12px] text-dim">original</span>
          <span className="absolute top-3 left-3 whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 font-mono text-[12px] text-dim">ascii</span>
        </div>
      )}

      {!st.hasMedia && (
        <div className="absolute inset-0 grid place-items-center p-4">
          <div className="w-full max-w-[520px]">
            {st.loading ? <div className="text-center font-mono text-dim">Loading…</div> : <Dropzone compact />}
          </div>
        </div>
      )}

      <AnimatePresence>
        {st.hasMedia && hover && st.fit && viewMode === 'ascii' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/70 px-2.5 py-1 text-[12.5px] text-dim">
            Drag to pan · Ctrl + scroll or pinch to zoom · double-click for 100%
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {dragOver && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-3 z-20 grid place-items-center rounded-xl bg-black/75 text-[17px] font-medium text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.5),0_0_60px_-10px_rgba(255,255,255,0.4)]">
            Drop to convert
          </motion.div>
        )}
      </AnimatePresence>
      {st.hasMedia && viewMode !== 'ascii' && (
        <button type="button" onClick={() => setViewMode('ascii')} className="absolute right-3 bottom-3 z-10 rounded-md bg-black/70 px-2.5 py-1.5 text-[12.5px] text-dim hover:text-white">
          Back to ASCII
        </button>
      )}
    </div>
  );
}

function PlaybackBar() {
  const c = studio();
  const st = useStatus();
  const range = useRef<HTMLInputElement>(null);
  const cur = useRef<HTMLSpanElement>(null);
  const scrubbing = useRef(false);
  const wasPlaying = useRef(false);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const v = c.video;
      if (v && range.current && !scrubbing.current) {
        const d = v.duration || 1;
        range.current.value = String(v.currentTime);
        range.current.style.setProperty('--p', `${(v.currentTime / d) * 100}%`);
        if (cur.current) cur.current.textContent = fmtTime(v.currentTime);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [c]);

  const rates = [0.25, 0.5, 1, 1.5, 2];
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-line px-2 py-1.5">
      <div className="flex items-center">
        <button type="button" onClick={() => c.toggle()} aria-label={st.playing ? 'Pause' : 'Play'} title={`${st.playing ? 'Pause' : 'Play'} (Space)`}
          className="grid h-10 w-10 place-items-center rounded-full bg-white text-black shadow-[0_0_20px_-4px_rgba(255,255,255,0.6)] transition-transform hover:scale-105 active:scale-95">
          <Icon name={st.playing ? 'pause' : 'play'} size={16} />
        </button>
        <IconButton icon="stepback" label="Previous frame" kbd="Shift+←" onClick={() => c.step(-1)} size={16} />
        <IconButton icon="step" label="Next frame" kbd="Shift+→" onClick={() => c.step(1)} size={16} />
        <IconButton icon="restart" label="Restart" kbd="R" onClick={() => c.restart()} size={16} />
      </div>
      <span ref={cur} className="w-[64px] text-right font-mono text-[12.5px] text-ink tabular-nums">{fmtTime(st.time)}</span>
      <input ref={range} type="range" aria-label="Timeline" className="rng tl mx-2 flex-1 basis-[160px]" min={0} max={st.duration || 0} step={0.001} defaultValue={0}
        onPointerDown={() => { scrubbing.current = true; wasPlaying.current = !!c.video && !c.video.paused; c.pause(); }}
        onPointerUp={() => { scrubbing.current = false; if (wasPlaying.current) c.play(); }}
        onChange={(e) => {
          const t = parseFloat(e.target.value);
          e.target.style.setProperty('--p', `${(t / (st.duration || 1)) * 100}%`);
          if (cur.current) cur.current.textContent = fmtTime(t);
          c.seek(t);
        }} />
      <span className="w-[64px] font-mono text-[12.5px] text-faint tabular-nums">{fmtTime(st.duration)}</span>
      <div className="flex items-center">
        <IconButton icon="loop" label={st.loop ? 'Loop on' : 'Loop off'} kbd="L" active={st.loop} onClick={() => c.setLoop(!st.loop)} size={16} />
        <IconButton icon={st.muted ? 'mute' : 'volume'} label={st.muted ? 'Unmute' : 'Mute'} kbd="M" onClick={() => c.setMuted(!st.muted)} size={16} />
        <label className="sr-only" htmlFor="rate">Playback speed</label>
        <select id="rate" value={st.rate} onChange={(e) => c.setRate(parseFloat(e.target.value))}
          className="sel h-9 rounded-md px-2 font-mono text-[12.5px] text-ink hairline">
          {rates.map((r) => <option key={r} value={r}>{r}×</option>)}
        </select>
      </div>
    </div>
  );
}

function StatusLine() {
  const st = useStatus();
  const stats = useStudio((s) => s.prefs.stats);
  if (!st.hasMedia) return null;
  const items = [
    `${st.cols}×${st.rows} chars`,
    `${(st.cols * st.rows).toLocaleString()} cells`,
    stats && `convert ${st.procMs.toFixed(1)} ms`,
    stats && (st.engine === 'worker' ? 'web worker' : 'main thread'),
    stats && `${st.renderFps} fps render`,
    stats && st.kind === 'video' && st.sourceFps ? `${st.sourceFps} fps decoded` : null,
  ].filter(Boolean);
  return (
    <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap border-t border-line px-3.5 py-2 font-mono text-[12px] text-faint scroll-thin">
      <span className={`h-1.5 w-1.5 flex-none rounded-full ${st.playing ? 'bg-[#5df58a] shadow-[0_0_8px_#5df58a]' : 'bg-white/40'}`} />
      {items.map((t, i) => <span key={i}>{i > 0 && <span className="mr-2 text-white/15">/</span>}{t}</span>)}
    </div>
  );
}
