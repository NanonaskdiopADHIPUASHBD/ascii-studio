// Shared types for the ASCII engine. Nothing in this folder imports React.

export type CharsetId = 'standard' | 'dense' | 'minimal' | 'blocks' | 'binary' | 'matrix' | 'custom';
export type ColorMode = 'mono' | 'grayscale' | 'original' | 'green' | 'amber' | 'palette';
export type Dither = 'none' | 'floyd' | 'atkinson' | 'bayer';

export interface Settings {
  charset: CharsetId;
  customChars: string;
  sortByDensity: boolean;
  columns: number;
  fontSize: number;
  charSpacing: number; // extra px between characters
  lineHeight: number; // multiple of font size
  contrast: number; // 0..3, 1 = neutral
  brightness: number; // -1..1, 0 = neutral
  gamma: number; // 0.2..3, 1 = neutral
  invert: boolean;
  edges: number; // 0..1 strength, 0 = off
  edgeStrokes: boolean; // directional characters on strong edges
  dither: Dither;
  smoothing: boolean;
  glow: number; // 0..1
  colorMode: ColorMode;
  fg: string;
  bg: string;
  palette: string[];
  animate: boolean;
  intensity: number; // 0..1
  flicker: boolean;
  reveal: boolean;
  lens: boolean;
}

/** Parameters the worker needs for one frame. Plain data so it can be posted. */
export interface ProcessParams {
  cols: number;
  rows: number;
  ss: number; // supersampling factor of the sampled bitmap
  levels: number; // number of characters in the ramp
  edgeBase: number; // atlas index of the first directional stroke glyph
  contrast: number;
  brightness: number;
  gamma: number;
  invert: boolean;
  edges: number;
  edgeStrokes: boolean;
  dither: Dither;
  smoothing: boolean;
  colorMode: ColorMode;
  fg: [number, number, number];
  ramp: [number, number, number][]; // color ramp for grayscale / terminal / palette modes
}

export interface FrameResult {
  cols: number;
  rows: number;
  chars: Uint8Array; // atlas index per cell
  colors: Uint8Array; // RGBA per cell
  ms: number;
}

export interface Layout {
  cols: number;
  rows: number;
  cellW: number; // css px
  cellH: number;
  glyphW: number;
  glyphH: number;
  width: number; // content size in css px
  height: number;
}
