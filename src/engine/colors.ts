import type { ColorMode, Settings } from './types';

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  let h = (hex || '#000').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/** Builds a 64-step color ramp indexed by luminance for the luminance-driven color modes. */
export function buildRamp(mode: ColorMode, s: Pick<Settings, 'palette' | 'fg'>): RGB[] {
  const stops: Record<string, string[]> = {
    grayscale: ['#1c1c1c', '#7a7a7a', '#ffffff'],
    green: ['#062b10', '#1fd45a', '#d6ffe2'],
    amber: ['#2e1600', '#ffa424', '#ffe8bd'],
    palette: s.palette.length >= 2 ? s.palette : ['#000000', '#ffffff'],
    mono: [s.fg, s.fg],
    original: [s.fg, s.fg],
  };
  const list = (stops[mode] ?? stops.mono).map(hexToRgb);
  const out: RGB[] = [];
  const N = 64;
  for (let i = 0; i < N; i++) {
    const t = (i / (N - 1)) * (list.length - 1);
    const k = Math.min(list.length - 2, Math.floor(t));
    const f = t - k;
    const a = list[k], b = list[k + 1];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
  }
  return out;
}
