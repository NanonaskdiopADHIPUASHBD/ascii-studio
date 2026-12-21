import type { BufferTarget, VideoSample } from 'mediabunny';
import { MONO_FONT, type GlyphAtlas } from './atlas';
import { bgRGBA, buildParams, computeLayout, sampleSource, type StudioController } from './controller';
import { processFrame } from './process';
import { GlyphRenderer } from './renderer';
import type { FrameResult, Layout, Settings } from './types';

export type ImageFormat = 'png' | 'svg' | 'txt';
export type VideoFormat = 'webm' | 'mp4';

export interface ExportOptions {
  scale: number;
  fps: number;
  bg: string;
  transparent: boolean;
  charColor: string | null; // null keeps the workspace colors
  quality: 'medium' | 'high' | 'max';
  audio: boolean;
}

export interface Progress { done: number; total: number; ratio: number; stage: string }

const MAX_PNG = 8192;
const MAX_VIDEO_W = 3840;
const MAX_VIDEO_H = 2160;

function exportSettings(s: Settings, o: ExportOptions): Settings {
  const out = { ...s, bg: o.bg };
  if (o.charColor) { out.colorMode = 'mono'; out.fg = o.charColor; }
  return out;
}

export function clampScale(layout: Layout, scale: number, video: boolean) {
  const maxW = video ? MAX_VIDEO_W : MAX_PNG;
  const maxH = video ? MAX_VIDEO_H : MAX_PNG;
  return Math.min(scale, maxW / layout.width, maxH / layout.height);
}

export function outputSize(layout: Layout, scale: number, video: boolean) {
  const s = clampScale(layout, scale, video);
  let w = Math.round(layout.width * s);
  let h = Math.round(layout.height * s);
  if (video) { w -= w % 2; h -= h % 2; }
  return { w: Math.max(2, w), h: Math.max(2, h), scale: s };
}

class FrameBaker {
  readonly sampler = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  readonly renderer: GlyphRenderer;
  constructor(public atlas: GlyphAtlas, public settings: Settings, public layout: Layout, public w: number, public h: number, public transparent: boolean) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    this.renderer = new GlyphRenderer(c, { preserve: true });
    this.renderer.setAtlas(atlas);
  }
  convert(src: CanvasImageSource | VideoSample): FrameResult {
    const p = buildParams(this.settings, this.atlas, this.layout);
    const sw = this.layout.cols * p.ss, sh = this.layout.rows * p.ss;
    let px: Uint8ClampedArray;
    if (isVideoSample(src)) {
      const c = this.sampler.canvas;
      if (c.width !== sw) c.width = sw;
      if (c.height !== sh) c.height = sh;
      this.sampler.imageSmoothingEnabled = this.settings.smoothing;
      this.sampler.imageSmoothingQuality = 'high';
      this.sampler.fillStyle = '#000';
      this.sampler.fillRect(0, 0, sw, sh);
      src.draw(this.sampler, 0, 0, sw, sh);
      px = this.sampler.getImageData(0, 0, sw, sh).data;
    } else {
      px = sampleSource(this.sampler, src, sw, sh, this.settings.smoothing);
    }
    const t0 = performance.now();
    const r = processFrame(px, p);
    return { cols: p.cols, rows: p.rows, chars: r.chars, colors: r.colors, ms: performance.now() - t0 };
  }
  draw(r: FrameResult) {
    this.renderer.upload(r, false);
    this.renderer.draw({
      layout: this.layout, scale: this.w / this.layout.width, offsetX: 0, offsetY: 0,
      bg: bgRGBA(this.settings, this.transparent), levels: this.atlas.levels, glow: this.settings.glow,
      time: 0, reveal: 1, morph: 1, flicker: 0, lens: 0, lensRadius: 0, mouseX: -1e4, mouseY: -1e4,
    });
    return this.renderer.canvas;
  }
  dispose() { this.renderer.dispose(); }
}

function isVideoSample(x: unknown): x is VideoSample {
  return !!x && typeof (x as VideoSample).draw === 'function' && 'timestamp' in (x as object) && !(x instanceof HTMLElement);
}

function currentLayout(ctrl: StudioController, s: Settings) {
  const el = ctrl.el!;
  const w = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
  const h = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
  return computeLayout(s, ctrl.atlas!, w, h, el instanceof HTMLVideoElement ? ctrl.maxVideoCols : 480);
}

/** Converts the frame on screen with export overrides, synchronously and at full quality. */
function bakeCurrent(ctrl: StudioController, o: ExportOptions) {
  if (!ctrl.el || !ctrl.atlas) throw new Error('Load an image or video first.');
  const s = exportSettings(ctrl.settings, o);
  const layout = currentLayout(ctrl, s);
  return { s, layout, atlas: ctrl.atlas };
}

export async function exportPNG(ctrl: StudioController, o: ExportOptions): Promise<Blob> {
  const { s, layout, atlas } = bakeCurrent(ctrl, o);
  const { w, h } = outputSize(layout, o.scale, false);
  const baker = new FrameBaker(atlas, s, layout, w, h, o.transparent);
  try {
    const canvas = baker.draw(baker.convert(ctrl.el!));
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG encoding failed.'))), 'image/png'));
  } finally {
    baker.dispose();
  }
}

function convertOnly(ctrl: StudioController, o: ExportOptions) {
  const { s, layout, atlas } = bakeCurrent(ctrl, o);
  const baker = new FrameBaker(atlas, s, layout, 2, 2, o.transparent);
  try {
    return { r: baker.convert(ctrl.el!), s, layout, atlas };
  } finally {
    baker.dispose();
  }
}

export function exportTXT(ctrl: StudioController, o: ExportOptions): string {
  const { r, atlas } = convertOnly(ctrl, o);
  return frameToText(r, atlas);
}

export function frameToText(r: FrameResult, atlas: GlyphAtlas): string {
  const lines: string[] = [];
  for (let y = 0; y < r.rows; y++) {
    let line = '';
    for (let x = 0; x < r.cols; x++) line += atlas.glyphs[r.chars[y * r.cols + x]] ?? ' ';
    lines.push(line.replace(/\s+$/, ''));
  }
  return lines.join('\n') + '\n';
}

const esc = (c: string) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c);
const hex2 = (v: number) => (v & 0xf0 | 0x08).toString(16).padStart(2, '0');

export function exportSVG(ctrl: StudioController, o: ExportOptions): string {
  const { r, s, layout, atlas } = convertOnly(ctrl, o);
  const L = layout;
  const { w, h } = outputSize(L, o.scale, false);
  const fs = +s.fontSize.toFixed(3);
  const xs = Array.from({ length: r.cols }, (_, x) => +(x * L.cellW + L.cellW / 2).toFixed(2)).join(' ');
  const mono = s.colorMode === 'mono';
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${+L.width.toFixed(2)} ${+L.height.toFixed(2)}">`,
  ];
  if (!o.transparent) parts.push(`<rect width="100%" height="100%" fill="${s.bg}"/>`);
  parts.push(`<g font-family='${MONO_FONT.replace(/'/g, '')}' font-size="${fs}" text-anchor="middle" dominant-baseline="central" xml:space="preserve" style="white-space:pre"${mono ? ` fill="${s.fg}"` : ''}>`);
  for (let y = 0; y < r.rows; y++) {
    const cy = +(y * L.cellH + L.cellH / 2 + fs * 0.04).toFixed(2);
    let row = '';
    if (mono) {
      for (let x = 0; x < r.cols; x++) row += esc(atlas.glyphs[r.chars[y * r.cols + x]] ?? ' ');
    } else {
      let run = '', runColor = '';
      for (let x = 0; x < r.cols; x++) {
        const i = y * r.cols + x;
        const ch = atlas.glyphs[r.chars[i]] ?? ' ';
        const col = '#' + hex2(r.colors[i * 4]) + hex2(r.colors[i * 4 + 1]) + hex2(r.colors[i * 4 + 2]);
        if (ch !== ' ' && col !== runColor) {
          if (run) row += runColor ? `<tspan fill="${runColor}">${run}</tspan>` : run;
          run = '';
          runColor = col;
        }
        run += esc(ch);
      }
      if (run) row += runColor ? `<tspan fill="${runColor}">${run}</tspan>` : run;
    }
    parts.push(`<text x="${xs}" y="${cy}">${row}</text>`);
  }
  parts.push('</g></svg>');
  return parts.join('\n');
}

// ---------------- video ----------------

// Mediabunny (muxing and WebCodecs plumbing) is loaded only when a video export needs it.
const mb = () => import('mediabunny');

export async function videoSupport(): Promise<{ webm: boolean; mp4: boolean; webcodecs: boolean; recorder: string[] }> {
  const { getFirstEncodableVideoCodec, WebMOutputFormat, Mp4OutputFormat } = await mb();
  const webcodecs = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  let webm = false, mp4 = false;
  if (webcodecs) {
    try {
      webm = !!(await getFirstEncodableVideoCodec(new WebMOutputFormat().getSupportedVideoCodecs(), { width: 1280, height: 720 }));
      mp4 = !!(await getFirstEncodableVideoCodec(new Mp4OutputFormat().getSupportedVideoCodecs(), { width: 1280, height: 720 }));
    } catch { /* ignore */ }
  }
  const recorder = typeof MediaRecorder === 'undefined' ? [] :
    ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1', 'video/mp4'].filter((t) => MediaRecorder.isTypeSupported(t));
  if (!webm) webm = recorder.some((t) => t.startsWith('video/webm'));
  if (!mp4) mp4 = recorder.some((t) => t.startsWith('video/mp4'));
  return { webm, mp4, webcodecs, recorder };
}


export async function exportVideo(
  ctrl: StudioController, format: VideoFormat, o: ExportOptions,
  onProgress: (p: Progress) => void, signal: AbortSignal,
): Promise<{ blob: Blob; note?: string }> {
  const v = ctrl.video;
  if (!v || !ctrl.file || !ctrl.atlas) throw new Error('Load a video first.');
  const { s, layout, atlas } = bakeCurrent(ctrl, o);
  const { w, h } = outputSize(layout, o.scale, true);
  const total = Math.max(1, Math.round((v.duration || 0) * o.fps));
  const baker = new FrameBaker(atlas, s, layout, w, h, false);
  try {
    if (typeof VideoEncoder !== 'undefined') {
      try {
        return await viaWebCodecs(ctrl.file, format, o, baker, total, onProgress, signal);
      } catch (e) {
        if (signal.aborted) throw e;
        if ((e as Error).name === 'NoFallback') throw e;
        console.warn('WebCodecs export failed, falling back to MediaRecorder', e);
      }
    }
    const blob = await viaRecorder(v.src, format, o, baker, onProgress, signal);
    return { blob, note: 'Exported in real time with MediaRecorder; audio is not included.' };
  } finally {
    baker.dispose();
  }
}

async function viaWebCodecs(
  file: Blob, format: VideoFormat, o: ExportOptions, baker: FrameBaker, total: number,
  onProgress: (p: Progress) => void, signal: AbortSignal,
): Promise<{ blob: Blob; note?: string }> {
  const {
    ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, QUALITY_HIGH, QUALITY_MEDIUM,
    QUALITY_VERY_HIGH, WebMOutputFormat, getFirstEncodableVideoCodec,
  } = await mb();
  const QUALITY = { medium: QUALITY_MEDIUM, high: QUALITY_HIGH, max: QUALITY_VERY_HIGH };
  const fmt = format === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat();
  const codec = await getFirstEncodableVideoCodec(fmt.getSupportedVideoCodecs(), { width: baker.w, height: baker.h });
  if (!codec) throw new Error(`This browser cannot encode ${format.toUpperCase()} video.`);
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const output = new Output({ format: fmt, target: new BufferTarget() });
  let frames = 0;
  const conversion = await Conversion.init({
    input, output,
    video: {
      codec, frameRate: o.fps, quality: QUALITY[o.quality], forceTranscode: true,
      processedWidth: baker.w, processedHeight: baker.h,
      process: (sample) => {
        const canvas = baker.draw(baker.convert(sample));
        frames++;
        return canvas;
      },
    },
    audio: o.audio ? {} : { discard: true },
  });
  if (!conversion.isValid) {
    const why = conversion.discardedTracks.map((d) => d.reason).join(', ');
    throw new Error('Conversion not possible: ' + why);
  }
  const audioDropped = o.audio && conversion.discardedTracks.some((d) => d.track.type === 'audio');
  conversion.onProgress = (p) => onProgress({ done: Math.min(total, frames), total, ratio: p, stage: 'Encoding' });
  const abort = () => { conversion.cancel(); };
  signal.addEventListener('abort', abort);
  try {
    await conversion.execute();
  } finally {
    signal.removeEventListener('abort', abort);
  }
  if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
  const buf = (output.target as BufferTarget).buffer;
  if (!buf) throw new Error('Encoder produced no data.');
  onProgress({ done: total, total, ratio: 1, stage: 'Done' });
  return { blob: new Blob([buf], { type: fmt.mimeType }), note: audioDropped ? 'The audio track could not be carried over in this format.' : undefined };
}

async function viaRecorder(
  src: string, format: VideoFormat, o: ExportOptions, baker: FrameBaker,
  onProgress: (p: Progress) => void, signal: AbortSignal,
): Promise<Blob> {
  const types = format === 'mp4' ? ['video/mp4;codecs=avc1', 'video/mp4'] : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mime = typeof MediaRecorder !== 'undefined' ? types.find((t) => MediaRecorder.isTypeSupported(t)) : undefined;
  if (!mime) throw new Error(`This browser cannot record ${format.toUpperCase()} video.`);
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.src = src;
  await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error('Could not reopen the video for export.')); });
  const canvas = baker.renderer.canvas;
  const stream = canvas.captureStream(o.fps);
  const bps = { medium: 4e6, high: 10e6, max: 24e6 }[o.quality];
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bps });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const total = Math.max(1, Math.round(v.duration * o.fps));
  const draw = () => baker.draw(baker.convert(v));
  draw();
  rec.start(250);
  await v.play();
  await new Promise<void>((res) => {
    const tick = () => {
      if (signal.aborted || v.ended) return res();
      draw();
      onProgress({ done: Math.round(v.currentTime * o.fps), total, ratio: v.currentTime / v.duration, stage: 'Recording' });
      if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(tick);
      else requestAnimationFrame(tick);
    };
    v.onended = () => res();
    tick();
  });
  await new Promise<void>((res) => { rec.onstop = () => res(); rec.stop(); });
  v.pause();
  v.removeAttribute('src');
  v.load();
  stream.getTracks().forEach((t) => t.stop());
  if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
  onProgress({ done: total, total, ratio: 1, stage: 'Done' });
  return new Blob(chunks, { type: mime.split(';')[0] });
}

/** Small JPEG preview plus the plain text of the frame on screen, for the session gallery. */
export function snapshotOf(ctrl: StudioController, maxW: number) {
  const o: ExportOptions = { scale: 1, fps: 30, bg: ctrl.settings.bg, transparent: false, charColor: null, quality: 'high', audio: false };
  const { s, layout, atlas } = bakeCurrent(ctrl, o);
  const sc = Math.min(2, maxW / layout.width);
  const w = Math.max(2, Math.round(layout.width * sc)), h = Math.max(2, Math.round(layout.height * sc));
  const baker = new FrameBaker(atlas, s, layout, w, h, false);
  try {
    const r = baker.convert(ctrl.el!);
    const canvas = baker.draw(r);
    return { thumb: canvas.toDataURL('image/jpeg', 0.82), text: frameToText(r, atlas), cols: r.cols, rows: r.rows };
  } finally {
    baker.dispose();
  }
}

/** Reads the clip's real frame rate from its container (presented-frame timing can under-count). */
export async function probeFps(file: Blob): Promise<number | null> {
  try {
    const { Input, BlobSource, ALL_FORMATS } = await mb();
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const stats = await track.computePacketStats(120);
    return stats.averagePacketRate > 0 ? Math.round(stats.averagePacketRate * 100) / 100 : null;
  } catch {
    return null;
  }
}
