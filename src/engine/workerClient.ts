import { processFrame } from './process';
import type { FrameResult, ProcessParams } from './types';

/**
 * Sends sampled pixels to the worker with at most one frame in flight. While the worker is
 * busy, only the newest frame is kept, so playback never builds a backlog or falls behind.
 * Falls back to the main thread if workers are unavailable or disabled.
 */
export class FrameProcessor {
  private worker: Worker | null = null;
  private busy = false;
  private queued: { rgba: Uint8ClampedArray; params: ProcessParams; cb: (r: FrameResult) => void } | null = null;
  private seq = 0;
  private pool: ArrayBuffer[] = [];
  private spareChars: ArrayBuffer | null = null;
  private spareColors: ArrayBuffer | null = null;
  private pending = new Map<number, (r: FrameResult) => void>();
  useWorker = true;

  constructor() {
    try {
      this.worker = new Worker(new URL('./ascii.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => this.onResult(e.data);
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.busy = false; this.flush(); };
    } catch {
      this.worker = null;
    }
  }

  get mode(): 'worker' | 'main' {
    return this.worker && this.useWorker ? 'worker' : 'main';
  }

  /** Borrow a pixel buffer of at least n bytes (returned by the worker for reuse). */
  borrow(n: number): Uint8ClampedArray {
    const i = this.pool.findIndex((b) => b.byteLength === n);
    const buf = i >= 0 ? this.pool.splice(i, 1)[0] : new ArrayBuffer(n);
    return new Uint8ClampedArray(buf);
  }

  submit(rgba: Uint8ClampedArray, params: ProcessParams, cb: (r: FrameResult) => void) {
    if (this.mode === 'main') {
      const t0 = performance.now();
      const r = processFrame(rgba, params);
      this.pool.push(rgba.buffer as ArrayBuffer);
      cb({ cols: params.cols, rows: params.rows, chars: r.chars, colors: r.colors, ms: performance.now() - t0 });
      return;
    }
    if (this.busy) {
      if (this.queued) this.pool.push(this.queued.rgba.buffer as ArrayBuffer);
      this.queued = { rgba, params, cb };
      return;
    }
    this.send(rgba, params, cb);
  }

  private send(rgba: Uint8ClampedArray, params: ProcessParams, cb: (r: FrameResult) => void) {
    const id = ++this.seq;
    this.busy = true;
    this.pending.set(id, cb);
    const cells = params.cols * params.rows;
    const chars = this.spareChars && this.spareChars.byteLength === cells ? this.spareChars : undefined;
    const colors = this.spareColors && this.spareColors.byteLength === cells * 4 ? this.spareColors : undefined;
    this.spareChars = this.spareColors = null;
    const transfer: Transferable[] = [rgba.buffer as ArrayBuffer];
    if (chars) transfer.push(chars);
    if (colors) transfer.push(colors);
    this.worker!.postMessage({ id, rgba: rgba.buffer, params, chars, colors }, transfer);
  }

  /** Hand result buffers back once the renderer has uploaded them. */
  recycle(r: FrameResult) {
    this.spareChars = r.chars.buffer as ArrayBuffer;
    this.spareColors = r.colors.buffer as ArrayBuffer;
  }

  private onResult(d: { id: number; rgba: ArrayBuffer; chars: ArrayBuffer; colors: ArrayBuffer; cols: number; rows: number; ms: number }) {
    this.busy = false;
    this.pool.push(d.rgba);
    if (this.pool.length > 4) this.pool.shift();
    const cb = this.pending.get(d.id);
    this.pending.delete(d.id);
    cb?.({ cols: d.cols, rows: d.rows, chars: new Uint8Array(d.chars), colors: new Uint8Array(d.colors), ms: d.ms });
    this.flush();
  }

  private flush() {
    const q = this.queued;
    if (!q) return;
    this.queued = null;
    this.submit(q.rgba, q.params, q.cb);
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
    this.queued = null;
    this.pool = [];
  }
}
