import { buildAtlas, GLYPH_BOX_H, type GlyphAtlas } from './atlas';
import { rawChars } from './charsets';
import { buildRamp, hexToRgb } from './colors';
import { GlyphRenderer } from './renderer';
import { FrameProcessor } from './workerClient';
import type { FrameResult, Layout, ProcessParams, Settings } from './types';

export type SourceKind = 'image' | 'video';

export interface StudioStatus {
  hasMedia: boolean;
  loading: boolean;
  kind: SourceKind | null;
  name: string;
  mediaW: number;
  mediaH: number;
  bytes: number;
  time: number;
  duration: number;
  playing: boolean;
  loop: boolean;
  muted: boolean;
  rate: number;
  cols: number;
  rows: number;
  zoom: number;
  fit: boolean;
  renderFps: number;
  sourceFps: number;
  procMs: number;
  engine: 'worker' | 'main';
  revealKey: number; // increments whenever a new media reveal starts
}

export interface ViewState { zoom: number; offsetX: number; offsetY: number; width: number; height: number }

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const EXT_KIND: Record<string, SourceKind> = { png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', mp4: 'video', mov: 'video', webm: 'video', m4v: 'video' };

export function kindOf(file: { type: string; name: string }): SourceKind | null {
  if (IMAGE_TYPES.includes(file.type)) return 'image';
  if (VIDEO_TYPES.includes(file.type)) return 'video';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_KIND[ext] ?? null;
}

export function computeLayout(s: Settings, atlas: GlyphAtlas, srcW: number, srcH: number, maxCols = 480): Layout {
  const glyphW = s.fontSize * atlas.aspect;
  const glyphH = s.fontSize * GLYPH_BOX_H;
  const cellW = glyphW + s.charSpacing;
  const cellH = s.fontSize * s.lineHeight;
  const cols = Math.max(8, Math.min(maxCols, Math.round(s.columns)));
  const rows = Math.max(4, Math.min(640, Math.round(cols * (srcH / Math.max(1, srcW)) * (cellW / cellH))));
  return { cols, rows, cellW, cellH, glyphW, glyphH, width: cols * cellW, height: rows * cellH };
}

export function buildParams(s: Settings, atlas: GlyphAtlas, layout: Layout): ProcessParams {
  const cells = layout.cols * layout.rows;
  return {
    cols: layout.cols, rows: layout.rows, ss: cells > 60000 ? 1 : 2,
    levels: atlas.levels, edgeBase: atlas.edgeBase,
    contrast: s.contrast, brightness: s.brightness, gamma: s.gamma, invert: s.invert,
    edges: s.edges, edgeStrokes: s.edgeStrokes, dither: s.dither, smoothing: s.smoothing,
    colorMode: s.colorMode, fg: hexToRgb(s.fg), ramp: buildRamp(s.colorMode, s),
  };
}

/** Draws any image/video/canvas source into the sampler and returns its pixels. */
export function sampleSource(
  ctx: CanvasRenderingContext2D, src: CanvasImageSource, w: number, h: number, smoothing: boolean,
): Uint8ClampedArray {
  const c = ctx.canvas;
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  ctx.imageSmoothingEnabled = smoothing;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

export function bgRGBA(s: Settings, transparent = false): [number, number, number, number] {
  const [r, g, b] = hexToRgb(s.bg);
  return [r / 255, g / 255, b / 255, transparent ? 0 : 1];
}

type Listener = () => void;

/**
 * Owns the media source, the worker pipeline and the preview renderer. The React UI talks
 * to this object only through its methods and the status snapshot.
 */
export class StudioController {
  settings: Settings;
  atlas: GlyphAtlas | null = null;
  layout: Layout | null = null;
  last: FrameResult | null = null;
  renderer: GlyphRenderer | null = null;
  readonly processor = new FrameProcessor();
  readonly sampler = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  el: HTMLVideoElement | HTMLImageElement | null = null;
  file: Blob | null = null;
  private url: string | null = null;
  private atlasKey = '';
  private listeners = new Set<Listener>();
  private viewListeners = new Set<Listener>();
  private snapshot: StudioStatus;
  private raf = 0;
  private dirty = true;
  private needSample = false;
  private revealStart = -1;
  private morphStart = -1;
  private mouse = { x: -1e4, y: -1e4, inside: false };
  private view = { zoom: 1, cx: 0, cy: 0, fit: true };
  private vw = 1;
  private vh = 1;
  private dpr = 1;
  private frameTimes: number[] = [];
  private mediaTimes: number[] = [];
  private lastEmit = 0;
  private lastFpsEmit = 0;
  private rvfcHandle = 0;
  private lastRvfc = 0;
  private lastSampledTime = -1;
  private lastDrawAt = 0;
  maxVideoCols = 240;
  dprCap = 2;
  onError: (msg: string) => void = () => {};

  constructor(settings: Settings) {
    this.settings = settings;
    this.snapshot = {
      hasMedia: false, loading: false, kind: null, name: '', mediaW: 0, mediaH: 0, bytes: 0,
      time: 0, duration: 0, playing: false, loop: true, muted: true, rate: 1,
      cols: 0, rows: 0, zoom: 1, fit: true, renderFps: 0, sourceFps: 0, procMs: 0,
      engine: this.processor.mode, revealKey: 0,
    };
    this.ensureAtlas();
    if (document.fonts?.ready) document.fonts.ready.then(() => { this.atlasKey = ''; this.ensureAtlas(); this.requestSample(); });
  }

  // ---------- subscription ----------
  subscribe = (l: Listener) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getStatus = () => this.snapshot;
  subscribeView = (l: Listener) => { this.viewListeners.add(l); return () => { this.viewListeners.delete(l); }; };
  private viewSnap: ViewState = { zoom: 1, offsetX: 0, offsetY: 0, width: 0, height: 0 };
  getView = () => this.viewSnap;

  private patch(p: Partial<StudioStatus>) {
    let changed = false;
    for (const k in p) {
      const key = k as keyof StudioStatus;
      if (this.snapshot[key] !== p[key]) { changed = true; break; }
    }
    if (!changed) return;
    this.snapshot = { ...this.snapshot, ...p };
    this.listeners.forEach((l) => l());
  }

  // ---------- mounting ----------
  attach(canvas: HTMLCanvasElement) {
    try {
      this.renderer = new GlyphRenderer(canvas);
      if (this.atlas) this.renderer.setAtlas(this.atlas);
      if (this.last) this.renderer.upload(this.last, false);
    } catch (e) {
      this.onError((e as Error).message);
    }
    this.loop();
  }

  detach() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.renderer?.dispose(false);
    this.renderer = null;
  }

  setViewport(w: number, h: number) {
    this.vw = Math.max(1, w);
    this.vh = Math.max(1, h);
    this.dpr = Math.min(this.dprCap, window.devicePixelRatio || 1);
    if (this.view.fit) this.fit();
    this.renderer?.resize(this.vw * this.dpr, this.vh * this.dpr);
    this.updateView();
    this.dirty = true;
  }

  // ---------- media ----------
  async load(file: Blob, name: string, kindHint?: SourceKind): Promise<void> {
    const kind = kindHint ?? kindOf({ type: file.type, name });
    if (!kind) throw new Error(`“${name}” isn’t a supported file. Use PNG, JPG, WEBP, MP4, MOV or WEBM.`);
    this.patch({ loading: true });
    const url = URL.createObjectURL(file);
    try {
      const el = kind === 'image' ? await loadImage(url) : await loadVideo(url, this.snapshot.muted, this.snapshot.loop);
      this.release();
      this.el = el;
      this.url = url;
      this.file = file;
      const w = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
      const h = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
      if (!w || !h) throw new Error('This file has no picture the browser can read.');
      this.mediaTimes = [];
      this.view.fit = true;
      this.patch({
        hasMedia: true, loading: false, kind, name, mediaW: w, mediaH: h, bytes: file.size,
        time: 0, duration: el instanceof HTMLVideoElement ? el.duration || 0 : 0, playing: false, sourceFps: 0,
        revealKey: this.snapshot.revealKey + 1,
      });
      if (el instanceof HTMLVideoElement) this.wireVideo(el);
      this.startReveal();
      this.requestSample();
    } catch (e) {
      URL.revokeObjectURL(url);
      this.patch({ loading: false });
      throw e;
    }
  }

  private wireVideo(v: HTMLVideoElement) {
    v.playbackRate = this.snapshot.rate;
    const sync = () => this.patch({ playing: !v.paused && !v.ended, time: v.currentTime, duration: v.duration || 0 });
    v.addEventListener('play', () => { sync(); this.armRvfc(); });
    v.addEventListener('pause', sync);
    v.addEventListener('ended', sync);
    v.addEventListener('durationchange', sync);
    v.addEventListener('seeked', () => { sync(); this.requestSample(); });
    v.addEventListener('loadeddata', () => this.requestSample());
    v.addEventListener('error', () => this.onError('The browser could not decode this video. Try an H.264 MP4 or a WebM file.'));
  }

  private armRvfc() {
    const v = this.el;
    if (!(v instanceof HTMLVideoElement) || !('requestVideoFrameCallback' in v)) return;
    if (this.rvfcHandle) v.cancelVideoFrameCallback(this.rvfcHandle);
    const cb = (_now: number, meta: VideoFrameCallbackMetadata) => {
      if (this.el !== v) return;
      this.lastRvfc = performance.now();
      this.noteMediaTime(meta.mediaTime);
      this.sampleNow();
      if (!v.paused) this.rvfcHandle = v.requestVideoFrameCallback(cb);
      else this.rvfcHandle = 0;
    };
    this.rvfcHandle = v.requestVideoFrameCallback(cb);
  }

  private noteMediaTime(t: number) {
    const m = this.mediaTimes;
    if (m.length && t <= m[m.length - 1]) { this.mediaTimes = [t]; return; }
    m.push(t);
    if (m.length > 40) m.shift();
    if (m.length > 10) {
      const d = m.slice(1).map((x, i) => x - m[i]).sort((a, b) => a - b);
      const med = d[d.length >> 1];
      if (med > 0) this.patch({ sourceFps: Math.round((1 / med) * 100) / 100 });
    }
  }

  remove() {
    this.release();
    this.last = null;
    this.layout = null;
    this.patch({ hasMedia: false, kind: null, name: '', mediaW: 0, mediaH: 0, bytes: 0, playing: false, time: 0, duration: 0, cols: 0, rows: 0, sourceFps: 0 });
    this.dirty = true;
  }

  private release() {
    const el = this.el;
    if (el instanceof HTMLVideoElement) {
      if (this.rvfcHandle) el.cancelVideoFrameCallback?.(this.rvfcHandle);
      this.rvfcHandle = 0;
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    el?.remove();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.el = null;
    this.file = null;
  }

  get video(): HTMLVideoElement | null {
    return this.el instanceof HTMLVideoElement ? this.el : null;
  }

  // ---------- playback ----------
  play() { const v = this.video; if (v) { if (v.ended) v.currentTime = 0; v.play().catch(() => this.onError('Playback was blocked by the browser. Click play again.')); } }
  pause() { this.video?.pause(); }
  toggle() { const v = this.video; if (!v) return; if (v.paused || v.ended) this.play(); else this.pause(); }
  restart() { const v = this.video; if (!v) return; v.currentTime = 0; this.play(); }
  seek(t: number) { const v = this.video; if (!v) return; v.currentTime = Math.max(0, Math.min(v.duration || 0, t)); this.patch({ time: v.currentTime }); }
  step(frames: number) { const v = this.video; if (!v) return; v.pause(); this.seek(v.currentTime + frames / (this.snapshot.sourceFps || 30)); }
  setLoop(on: boolean) { if (this.video) this.video.loop = on; this.patch({ loop: on }); }
  setMuted(on: boolean) { if (this.video) this.video.muted = on; this.patch({ muted: on }); }
  setRate(r: number) { if (this.video) this.video.playbackRate = r; this.patch({ rate: r }); }

  // ---------- settings ----------
  setSettings(s: Settings) {
    const prev = this.settings;
    this.settings = s;
    if (rawChars(s) + s.sortByDensity !== rawChars(prev) + prev.sortByDensity) this.ensureAtlas();
    const renderOnly: (keyof Settings)[] = ['bg', 'glow', 'animate', 'intensity', 'flicker', 'reveal', 'lens'];
    const changed = (Object.keys(s) as (keyof Settings)[]).filter((k) => s[k] !== prev[k]);
    if (changed.some((k) => !renderOnly.includes(k))) {
      if (s.animate && s.reveal && this.video?.paused !== false) this.morphStart = performance.now();
      this.requestSample();
    }
    this.dirty = true;
  }

  private ensureAtlas() {
    const key = rawChars(this.settings) + '|' + this.settings.sortByDensity;
    if (key === this.atlasKey && this.atlas) return;
    this.atlasKey = key;
    this.atlas = buildAtlas(rawChars(this.settings), this.settings.sortByDensity);
    this.renderer?.setAtlas(this.atlas);
    this.dirty = true;
  }

  startReveal() {
    if (this.settings.animate && this.settings.reveal) this.revealStart = performance.now();
    else this.revealStart = -1;
    this.dirty = true;
  }

  // ---------- sampling ----------
  requestSample() { this.needSample = true; }

  private sampleNow() {
    const el = this.el;
    const atlas = this.atlas;
    if (!el || !atlas) return;
    const w = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
    const h = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
    if (!w || !h) return;
    if (el instanceof HTMLVideoElement && el.readyState < 2) return;
    const maxCols = el instanceof HTMLVideoElement ? this.maxVideoCols : 480;
    const layout = computeLayout(this.settings, atlas, w, h, maxCols);
    const params = buildParams(this.settings, atlas, layout);
    const sw = layout.cols * params.ss, sh = layout.rows * params.ss;
    let px: Uint8ClampedArray;
    try {
      px = sampleSource(this.sampler, el, sw, sh, this.settings.smoothing);
    } catch {
      this.onError('This media could not be read for conversion.');
      return;
    }
    const buf = this.processor.borrow(px.byteLength);
    buf.set(px);
    const isVideoFrame = el instanceof HTMLVideoElement && !el.paused;
    this.processor.submit(buf, params, (r) => {
      if (this.el !== el) return;
      const sizeChanged = !this.layout || this.layout.cols !== r.cols || this.layout.rows !== r.rows || this.layout.width !== layout.width || this.layout.height !== layout.height;
      this.layout = layout;
      this.last = r;
      const morph = !isVideoFrame && this.morphStart > 0 && !sizeChanged;
      if (!morph) this.morphStart = -1;
      this.renderer?.upload(r, morph);
      if (sizeChanged) { if (this.view.fit) this.fit(); this.updateView(); }
      this.patch({ cols: r.cols, rows: r.rows, procMs: Math.round(r.ms * 10) / 10, engine: this.processor.mode });
      this.dirty = true;
    });
    if (el instanceof HTMLVideoElement) this.lastSampledTime = el.currentTime;
  }

  // ---------- view ----------
  fit() {
    const L = this.layout;
    this.view.fit = true;
    if (!L) return;
    const z = Math.min(this.vw / L.width, this.vh / L.height) * 0.94;
    this.view.zoom = Math.max(0.05, z);
    this.view.cx = L.width / 2;
    this.view.cy = L.height / 2;
    this.updateView();
  }

  zoomBy(f: number, ax = this.vw / 2, ay = this.vh / 2) {
    const v = this.view;
    const nz = Math.max(0.05, Math.min(16, v.zoom * f));
    // keep the content point under the anchor fixed
    const px = v.cx + (ax - this.vw / 2) / v.zoom;
    const py = v.cy + (ay - this.vh / 2) / v.zoom;
    v.cx = px - (ax - this.vw / 2) / nz;
    v.cy = py - (ay - this.vh / 2) / nz;
    v.zoom = nz;
    v.fit = false;
    this.updateView();
  }

  setZoom(z: number) { this.zoomBy(z / this.view.zoom); }

  pan(dx: number, dy: number) {
    this.view.cx -= dx / this.view.zoom;
    this.view.cy -= dy / this.view.zoom;
    this.view.fit = false;
    this.updateView();
  }

  setMouse(x: number, y: number, inside: boolean) {
    this.mouse = { x, y, inside };
    if (this.settings.lens) this.dirty = true;
  }

  private updateView() {
    const L = this.layout;
    const v = this.view;
    const offsetX = v.cx - this.vw / 2 / v.zoom;
    const offsetY = v.cy - this.vh / 2 / v.zoom;
    this.viewSnap = { zoom: v.zoom, offsetX, offsetY, width: L?.width ?? 0, height: L?.height ?? 0 };
    this.viewListeners.forEach((l) => l());
    this.patch({ zoom: v.zoom, fit: v.fit });
    this.dirty = true;
  }

  // ---------- loop ----------
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const v = this.video;
    if (v && !v.paused) {
      // Fallback when requestVideoFrameCallback is missing or stalled
      const rvfcOk = 'requestVideoFrameCallback' in v && now - this.lastRvfc < 250;
      if (!rvfcOk && v.currentTime !== this.lastSampledTime) this.sampleNow();
      if (now - this.lastEmit > 120) { this.lastEmit = now; this.patch({ time: v.currentTime }); }
    }
    if (this.needSample) { this.needSample = false; this.sampleNow(); }
    while (this.frameTimes.length && now - this.frameTimes[0] > 1000) this.frameTimes.shift();
    if (now - this.lastFpsEmit > 500) {
      this.lastFpsEmit = now;
      this.patch({ renderFps: this.frameTimes.length });
    }

    const s = this.settings;
    const anim = s.animate;
    const revealDur = 700 + 900 * s.intensity;
    const reveal = this.revealStart > 0 ? Math.min(1, (now - this.revealStart) / revealDur) : 1;
    if (reveal >= 1) this.revealStart = -1;
    const morph = this.morphStart > 0 ? Math.min(1, (now - this.morphStart) / 320) : 1;
    if (morph >= 1) this.morphStart = -1;
    const flicker = anim && s.flicker ? 0.004 + s.intensity * 0.05 : 0;
    const lens = anim && s.lens && this.mouse.inside ? 0.4 + s.intensity * 0.6 : 0;
    const animating = reveal < 1 || morph < 1 || flicker > 0;
    // still images with only flicker running are drawn at ~30 fps to save power
    const minGap = reveal < 1 || morph < 1 || lens > 0 ? 0 : 30;
    if (!(this.dirty || (animating && now - this.lastDrawAt >= minGap))) return;
    if (!this.renderer || !this.layout || !this.renderer.hasFrame || !this.snapshot.hasMedia) {
      this.dirty = false;
      return;
    }
    this.dirty = false;
    this.lastDrawAt = now;
    const vs = this.viewSnap;
    this.renderer.draw({
      layout: this.layout, scale: vs.zoom * this.dpr, offsetX: vs.offsetX, offsetY: vs.offsetY,
      bg: bgRGBA(s), levels: this.atlas!.levels, glow: s.glow, time: now / 1000, reveal, morph, flicker,
      lens, lensRadius: 120 * this.dpr, mouseX: this.mouse.x * this.dpr, mouseY: this.mouse.y * this.dpr,
    });
    this.frameTimes.push(now);
  };

  /** Plain-text version of the current frame. */
  toText(): string {
    const r = this.last, a = this.atlas;
    if (!r || !a) return '';
    const lines: string[] = [];
    for (let y = 0; y < r.rows; y++) {
      let line = '';
      for (let x = 0; x < r.cols; x++) line += a.glyphs[r.chars[y * r.cols + x]] ?? ' ';
      lines.push(line.replace(/\s+$/, ''));
    }
    return lines.join('\n');
  }

  setUseWorker(on: boolean) {
    this.processor.useWorker = on;
    this.patch({ engine: this.processor.mode });
    this.requestSample();
  }

  dispose() {
    this.detach();
    this.release();
    this.processor.dispose();
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('The browser could not decode this image. It may be damaged or in an unsupported format.'));
    img.src = url;
  });
}

function loadVideo(url: string, muted: boolean, loop: boolean): Promise<HTMLVideoElement> {
  return new Promise((res, rej) => {
    const v = document.createElement('video');
    v.playsInline = true;
    v.muted = muted;
    v.loop = loop;
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    const done = () => { cleanup(); res(v); };
    const fail = () => { cleanup(); rej(new Error('The browser could not decode this video. Try an H.264 MP4 or a WebM file.')); };
    const timer = setTimeout(() => { cleanup(); rej(new Error('The video took too long to load.')); }, 20000);
    const cleanup = () => { clearTimeout(timer); v.removeEventListener('loadeddata', done); v.removeEventListener('error', fail); };
    v.addEventListener('loadeddata', done);
    v.addEventListener('error', fail);
    v.src = url;
    v.load();
  });
}
