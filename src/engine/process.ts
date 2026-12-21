import type { ProcessParams } from './types';

// Pure pixel → character conversion. Runs inside the Web Worker (and on the main thread
// as a fallback / for deterministic export). No DOM access here.

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

interface Scratch {
  lum: Float32Array;
  cell: Float32Array;
  rgb: Float32Array;
  mag: Float32Array;
  ang: Float32Array;
}
let scratch: Scratch | null = null;
function getScratch(px: number, cells: number): Scratch {
  if (!scratch || scratch.lum.length < px || scratch.cell.length < cells) {
    scratch = {
      lum: new Float32Array(px),
      cell: new Float32Array(cells),
      rgb: new Float32Array(cells * 3),
      mag: new Float32Array(cells),
      ang: new Float32Array(cells),
    };
  }
  return scratch;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function processFrame(
  rgba: Uint8ClampedArray | Uint8Array,
  p: ProcessParams,
  out?: { chars: Uint8Array; colors: Uint8Array },
): { chars: Uint8Array; colors: Uint8Array } {
  const { cols, rows, ss, levels } = p;
  const W = cols * ss;
  const H = rows * ss;
  const cells = cols * rows;
  const S = getScratch(W * H, cells);
  const chars = out && out.chars.length === cells ? out.chars : new Uint8Array(cells);
  const colors = out && out.colors.length === cells * 4 ? out.colors : new Uint8Array(cells * 4);

  // 1. luminance of every sampled pixel
  const lum = S.lum;
  for (let i = 0, j = 0; i < W * H; i++, j += 4) {
    lum[i] = (0.2126 * rgba[j] + 0.7152 * rgba[j + 1] + 0.0722 * rgba[j + 2]) / 255;
  }

  // 2. per-cell value + color (box average, or the centre sample when smoothing is off)
  const inv = 1 / (ss * ss);
  const mid = ss >> 1;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const c = cy * cols + cx;
      let l = 0, r = 0, g = 0, b = 0;
      if (p.smoothing) {
        for (let y = 0; y < ss; y++) {
          let i = (cy * ss + y) * W + cx * ss;
          for (let x = 0; x < ss; x++, i++) {
            const j = i * 4;
            l += lum[i];
            r += rgba[j];
            g += rgba[j + 1];
            b += rgba[j + 2];
          }
        }
        l *= inv; r *= inv; g *= inv; b *= inv;
      } else {
        const i = (cy * ss + mid) * W + cx * ss + mid;
        const j = i * 4;
        l = lum[i]; r = rgba[j]; g = rgba[j + 1]; b = rgba[j + 2];
      }
      S.cell[c] = l;
      S.rgb[c * 3] = r / 255;
      S.rgb[c * 3 + 1] = g / 255;
      S.rgb[c * 3 + 2] = b / 255;
    }
  }

  // 3. Sobel edges on the full-resolution luminance, strongest response per cell
  const useEdges = p.edges > 0.001;
  if (useEdges) {
    S.mag.fill(0, 0, cells);
    for (let y = 1; y < H - 1; y++) {
      const cy = (y / ss) | 0;
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const a = lum[i - W - 1], bb = lum[i - W], c = lum[i - W + 1];
        const d = lum[i - 1], f = lum[i + 1];
        const g2 = lum[i + W - 1], h = lum[i + W], k = lum[i + W + 1];
        const gx = c + 2 * f + k - (a + 2 * d + g2);
        const gy = g2 + 2 * h + k - (a + 2 * bb + c);
        const m = Math.sqrt(gx * gx + gy * gy) * 0.25;
        const ci = cy * cols + ((x / ss) | 0);
        if (m > S.mag[ci]) {
          S.mag[ci] = m;
          S.ang[ci] = Math.atan2(gy, gx);
        }
      }
    }
  }

  // 4. tone adjustments
  const { contrast, brightness, invert } = p;
  const ig = 1 / Math.max(0.05, p.gamma);
  const tone = (v: number) => {
    v = (v - 0.5) * contrast + 0.5 + brightness;
    v = clamp01(v);
    v = Math.pow(v, ig);
    return invert ? 1 - v : v;
  };
  const vals = S.cell;
  for (let c = 0; c < cells; c++) {
    let v = tone(vals[c]);
    if (useEdges) {
      const e = smooth(0.06, 0.45, S.mag[c]) * p.edges;
      v = v * (1 - e * 0.65) + e;
    }
    vals[c] = clamp01(v);
  }

  // 5. quantise to ramp levels, with optional dithering
  const maxL = levels - 1;
  if (p.dither === 'floyd' || p.dither === 'atkinson') {
    const atk = p.dither === 'atkinson';
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = y * cols + x;
        const v = clamp01(vals[c]);
        const q = Math.round(v * maxL);
        chars[c] = q;
        const err = v - q / maxL;
        if (atk) {
          const e = err / 8;
          if (x + 1 < cols) vals[c + 1] += e;
          if (x + 2 < cols) vals[c + 2] += e;
          if (y + 1 < rows) {
            if (x > 0) vals[c + cols - 1] += e;
            vals[c + cols] += e;
            if (x + 1 < cols) vals[c + cols + 1] += e;
          }
          if (y + 2 < rows) vals[c + 2 * cols] += e;
        } else {
          if (x + 1 < cols) vals[c + 1] += (err * 7) / 16;
          if (y + 1 < rows) {
            if (x > 0) vals[c + cols - 1] += (err * 3) / 16;
            vals[c + cols] += (err * 5) / 16;
            if (x + 1 < cols) vals[c + cols + 1] += err / 16;
          }
        }
        vals[c] = v;
      }
    }
  } else if (p.dither === 'bayer') {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = y * cols + x;
        const t = BAYER4[(y & 3) * 4 + (x & 3)];
        chars[c] = Math.min(maxL, Math.floor(vals[c] * maxL + t));
      }
    }
  } else {
    for (let c = 0; c < cells; c++) chars[c] = Math.round(vals[c] * maxL);
  }

  // 6. directional strokes on strong edges
  if (useEdges && p.edgeStrokes) {
    const thr = 0.5 - 0.38 * p.edges;
    for (let c = 0; c < cells; c++) {
      if (S.mag[c] > thr) {
        let a = (S.ang[c] * 180) / Math.PI;
        if (a < 0) a += 180;
        const bin = a < 22.5 || a >= 157.5 ? 0 : a < 67.5 ? 1 : a < 112.5 ? 2 : 3;
        chars[c] = p.edgeBase + bin;
        vals[c] = Math.max(vals[c], 0.85);
      }
    }
  }

  // 7. per-cell colors
  const mode = p.colorMode;
  const ramp = p.ramp;
  const rl = ramp.length - 1;
  for (let c = 0; c < cells; c++) {
    const o = c * 4;
    if (mode === 'mono') {
      colors[o] = p.fg[0]; colors[o + 1] = p.fg[1]; colors[o + 2] = p.fg[2];
    } else if (mode === 'original') {
      colors[o] = tone(S.rgb[c * 3]) * 255;
      colors[o + 1] = tone(S.rgb[c * 3 + 1]) * 255;
      colors[o + 2] = tone(S.rgb[c * 3 + 2]) * 255;
    } else {
      const k = ramp[Math.round(clamp01(vals[c]) * rl)];
      colors[o] = k[0]; colors[o + 1] = k[1]; colors[o + 2] = k[2];
    }
    colors[o + 3] = 255;
  }
  return { chars, colors };
}

function smooth(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
