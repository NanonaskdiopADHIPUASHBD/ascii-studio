import type { CharsetId, ColorMode, Settings } from './types';

export interface CharsetPreset {
  id: CharsetId;
  label: string;
  chars: string; // ordered light → dense; re-sorted by measured ink when sortByDensity is on
}

export const CHARSETS: CharsetPreset[] = [
  { id: 'standard', label: 'Standard', chars: ' .:-=+*#%@' },
  { id: 'dense', label: 'Dense', chars: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$" },
  { id: 'minimal', label: 'Minimal', chars: ' .:░▒▓' },
  { id: 'blocks', label: 'Blocks', chars: ' ░▒▓█' },
  { id: 'binary', label: 'Binary', chars: ' 01' },
  { id: 'matrix', label: 'Matrix', chars: ' ･:ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ012345789Z' },
  { id: 'custom', label: 'Custom', chars: '' },
];

/** Directional stroke glyphs used by edge detection, appended after the ramp in the atlas. */
export const EDGE_GLYPHS = ['|', '/', '-', '\\'];

export const MAX_RAMP = 200;

export function rawChars(s: Pick<Settings, 'charset' | 'customChars'>): string {
  if (s.charset === 'custom') {
    const uniq = Array.from(new Set(Array.from(s.customChars || ''))).slice(0, MAX_RAMP).join('');
    return uniq.length >= 2 ? uniq : ' .:-=+*#%@';
  }
  return CHARSETS.find((c) => c.id === s.charset)?.chars ?? CHARSETS[0].chars;
}

export const COLOR_MODES: { id: ColorMode; label: string }[] = [
  { id: 'mono', label: 'Mono' },
  { id: 'grayscale', label: 'Grayscale' },
  { id: 'original', label: 'Original' },
  { id: 'green', label: 'Green' },
  { id: 'amber', label: 'Amber' },
  { id: 'palette', label: 'Palette' },
];

export const PALETTES: { name: string; stops: string[] }[] = [
  { name: 'Ember', stops: ['#1a0600', '#c2330e', '#ff9a3c', '#fff1d6'] },
  { name: 'Glacier', stops: ['#020d1a', '#0f5e9c', '#62c6ff', '#f0fbff'] },
  { name: 'Rose', stops: ['#14040a', '#9e1c4a', '#ff7aa8', '#fff0f5'] },
  { name: 'Moss', stops: ['#050a03', '#3f6b1f', '#b7d96b', '#f6ffe0'] },
  { name: 'Paper', stops: ['#f4f1ea', '#a9a49a', '#55524c', '#121212'] },
];

export const DEFAULT_SETTINGS: Settings = {
  charset: 'standard',
  customChars: ' .,:;ox%#@',
  sortByDensity: true,
  columns: 160,
  fontSize: 10,
  charSpacing: 0,
  lineHeight: 1,
  contrast: 1.15,
  brightness: 0,
  gamma: 1,
  invert: false,
  edges: 0,
  edgeStrokes: false,
  dither: 'none',
  smoothing: true,
  glow: 0.25,
  colorMode: 'mono',
  fg: '#f2f2f2',
  bg: '#000000',
  palette: PALETTES[0].stops.slice(),
  animate: true,
  intensity: 0.5,
  flicker: true,
  reveal: true,
  lens: true,
};
