/// <reference lib="webworker" />
import { processFrame } from './process';
import type { ProcessParams } from './types';

// Off-main-thread conversion. Buffers are transferred both ways so nothing is copied.
interface Req { id: number; rgba: ArrayBuffer; params: ProcessParams; chars?: ArrayBuffer; colors?: ArrayBuffer }

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, rgba, params, chars, colors } = e.data;
  const t0 = performance.now();
  const cells = params.cols * params.rows;
  const out = chars && colors && chars.byteLength === cells && colors.byteLength === cells * 4
    ? { chars: new Uint8Array(chars), colors: new Uint8Array(colors) }
    : undefined;
  const res = processFrame(new Uint8ClampedArray(rgba), params, out);
  const ms = performance.now() - t0;
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(
    { id, rgba, chars: res.chars.buffer, colors: res.colors.buffer, cols: params.cols, rows: params.rows, ms },
    [rgba, res.chars.buffer as ArrayBuffer, res.colors.buffer as ArrayBuffer],
  );
};
