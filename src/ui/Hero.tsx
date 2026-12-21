import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { MONO_FONT } from '../engine/atlas';
import { ACCEPT, openFile } from '../lib/studio';
import { useStudio } from '../state/store';
import { Icon, Spinner } from './controls';

const RAMP = ' .·:-=+*#%@';

/** Slowly drifting ASCII interference field behind the hero. */
export function AsciiBackdrop({ animate, intensity }: { animate: boolean; intensity: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const mouse = useRef({ x: -9999, y: -9999 });
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    let raf = 0, visible = true, last = 0, w = 0, h = 0, cols = 0, rows = 0, dpr = 1;
    const fs = 13;
    const cw = fs * 0.6, ch = fs * 1.05;
    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      cols = Math.ceil(w / cw); rows = Math.ceil(h / ch);
    };
    const frame = (t: number) => {
      const time = t / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.font = `${fs}px ${MONO_FONT}`;
      ctx.textBaseline = 'top';
      const layers = [['', 'rgba(255,255,255,0.13)'], ['', 'rgba(255,255,255,0.28)'], ['', 'rgba(255,255,255,0.55)']];
      const mx = mouse.current.x, my = mouse.current.y;
      for (let y = 0; y < rows; y++) {
        let a = '', b = '', c = '';
        for (let x = 0; x < cols; x++) {
          const nx = x / cols, ny = y / rows;
          let v = Math.sin(nx * 9 + time * 0.35 + Math.sin(ny * 6 - time * 0.22) * 1.6)
            * Math.cos(ny * 7 - time * 0.28 + Math.cos(nx * 5 + time * 0.17) * 1.2);
          v = v * 0.5 + 0.5;
          v *= 0.25 + 0.75 * Math.pow(nx, 0.9); // fade toward the headline side
          const dx = x * cw - mx, dy = y * ch - my;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < 180) v += (1 - d / 180) * 0.5 * Math.sin(d * 0.08 - time * 4) ** 2;
          const k = Math.max(0, Math.min(RAMP.length - 1, Math.floor(v * RAMP.length)));
          const g = RAMP[k];
          const layer = v > 0.72 ? 2 : v > 0.45 ? 1 : 0;
          a += layer === 0 ? g : ' ';
          b += layer === 1 ? g : ' ';
          c += layer === 2 ? g : ' ';
        }
        layers[0][0] = a; layers[1][0] = b; layers[2][0] = c;
        for (const [s, col] of layers) { ctx.fillStyle = col; ctx.fillText(s, 0, y * ch); }
      }
    };
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || t - last < 1000 / (14 + intensity * 16)) return;
      last = t;
      frame(t);
    };
    resize();
    const ro = new ResizeObserver(() => { resize(); if (!animate) frame(4000); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);
    if (animate) raf = requestAnimationFrame(loop);
    else document.fonts?.ready.then(() => frame(4000));
    const mm = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    window.addEventListener('pointermove', mm, { passive: true });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); window.removeEventListener('pointermove', mm); };
  }, [animate, intensity]);
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 h-full w-full [mask-image:radial-gradient(120%_90%_at_70%_40%,#000_35%,transparent_85%)]" />;
}

export function Dropzone({ onLoaded, compact = false }: { onLoaded?: () => void; compact?: boolean }) {
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const take = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setBusy(f.name);
    const ok = await openFile(f);
    setBusy(null);
    if (ok) onLoaded?.();
  };
  return (
    <motion.div
      onDragEnter={(e) => { e.preventDefault(); setOver(true); }}
      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
      animate={{ scale: over ? 1.015 : 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
      className={`glass relative flex flex-col items-center justify-center overflow-hidden rounded-xl text-center transition-shadow duration-300 ${compact ? 'min-h-[240px] p-6' : 'min-h-[300px] p-8'} ${over ? 'shadow-[0_0_0_1px_rgba(255,255,255,0.6),0_0_60px_-10px_rgba(255,255,255,0.45)]' : 'shadow-[0_0_0_1px_rgba(255,255,255,0.07)]'}`}>
      <svg className="pointer-events-none absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)] overflow-visible" aria-hidden="true">
        <rect width="100%" height="100%" rx="9" fill="none" vectorEffect="non-scaling-stroke"
          stroke={over ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.16)'} strokeWidth="1.5" strokeDasharray="6 6" className="ants" />
      </svg>
      <AnimatePresence mode="wait">
        {busy ? (
          <motion.div key="busy" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="flex flex-col items-center gap-3">
            <div className="text-[28px]"><Spinner /></div>
            <div className="text-[15px] text-ink">Decoding {busy}</div>
            <div className="font-mono text-[13px] text-faint">reading pixels<span className="caret">_</span></div>
          </motion.div>
        ) : (
          <motion.div key="idle" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="flex flex-col items-center">
            <motion.pre aria-hidden="true" animate={{ y: over ? -4 : 0 }} className="m-0 font-mono text-[13px] leading-[1.15] text-dim">
{`  .--------.
  |  ^  ^  |
  |   \\/   |
  '--------'`}
            </motion.pre>
            <div className="mt-4 text-[19px] font-medium text-ink">{over ? 'Release to convert' : 'Drop an image or video'}</div>
            <div className="mt-1 text-[14px] text-dim">PNG, JPG, WEBP, MP4, MOV, WEBM. Files never leave your device.</div>
            <button type="button" onClick={() => input.current?.click()}
              className="mt-5 inline-flex h-11 items-center gap-2 rounded-lg bg-white px-5 text-[14px] font-semibold text-black shadow-[0_0_28px_-6px_rgba(255,255,255,0.6)] transition-transform hover:scale-[1.02] active:scale-[0.98]">
              <Icon name="upload" size={16} /> Browse files
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <input ref={input} type="file" hidden accept={ACCEPT}
        onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
    </motion.div>
  );
}

export function Hero({ onLoaded }: { onLoaded: () => void }) {
  const { animate, intensity } = useStudio((s) => s.settings);
  const words = ['TURN', 'PIXELS', 'INTO', 'CHARACTERS.'];
  return (
    <section className="relative overflow-hidden border-b border-line bg-black">
      <AsciiBackdrop animate={animate} intensity={intensity} />
      <div className="pointer-events-none absolute inset-0 bg-black/55 lg:bg-[radial-gradient(80%_60%_at_10%_30%,rgba(0,0,0,0.92),transparent_70%)]" />
      <div className="relative mx-auto grid max-w-[1320px] items-center gap-10 px-[max(4vw,16px)] py-[clamp(48px,8vw,110px)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div>
          <h1 className="m-0 text-[clamp(44px,7.4vw,96px)] font-semibold leading-[0.95] tracking-[-0.035em] text-white">
            {words.map((w, i) => (
              <motion.span key={w} className="mr-[0.22em] inline-block" initial={{ opacity: 0, y: 24, filter: 'blur(8px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.08 + i * 0.09, duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}>
                {w}
              </motion.span>
            ))}
          </h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.8 }}
            className="mt-6 max-w-[34ch] text-[clamp(17px,1.6vw,21px)] leading-snug text-dim">
            Transform images and motion into living ASCII art.
          </motion.p>
          <motion.dl initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7, duration: 0.8 }}
            className="mt-10 grid max-w-[520px] grid-cols-3 gap-4 border-t border-line pt-5">
            {[['WebGL2', 'glyph renderer'], ['6', 'color modes'], ['5', 'export formats']].map(([k, v]) => (
              <div key={v}>
                <dt className="font-mono text-[20px] text-white">{k}</dt>
                <dd className="m-0 mt-0.5 text-[13px] text-faint">{v}</dd>
              </div>
            ))}
          </motion.dl>
        </div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}>
          <Dropzone onLoaded={onLoaded} />
        </motion.div>
      </div>
    </section>
  );
}
