import { EDGE_GLYPHS } from './charsets';

export const MONO_FONT = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
export const GLYPH_BOX_H = 1.15; // glyph box height as a multiple of font size

export interface GlyphAtlas {
  canvas: HTMLCanvasElement;
  alpha: Uint8Array;
  width: number;
  height: number;
  /** Ramp characters ordered light → dense (atlas indices 0..levels-1). */
  ramp: string[];
  /** Every glyph in atlas order: ramp, then directional strokes. */
  glyphs: string[];
  levels: number;
  edgeBase: number;
  aspect: number; // advance width / font size
  cols: number;
  cellW: number;
  cellH: number;
  glyphW: number;
  glyphH: number;
  pad: number;
}

const F = 56; // atlas font size in px
const PAD = 8;

export function buildAtlas(chars: string, sortByDensity: boolean): GlyphAtlas {
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = `${F}px ${MONO_FONT}`;
  const aspect = Math.max(0.45, Math.min(0.75, probe.measureText('M').width / F));
  const gw = Math.ceil(F * aspect);
  const gh = Math.ceil(F * GLYPH_BOX_H);
  const cw = gw + PAD * 2;
  const ch = gh + PAD * 2;

  let list = Array.from(chars);
  if (!list.includes(' ')) list.unshift(' ');
  const all = [...list, ...EDGE_GLYPHS];
  const cols = 16;
  const rows = Math.ceil(all.length / cols);
  const canvas = document.createElement('canvas');
  canvas.width = cols * cw;
  canvas.height = rows * ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  const draw = (glyphs: string[]) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${F}px ${MONO_FONT}`;
    glyphs.forEach((g, i) => {
      const x = (i % cols) * cw + PAD + gw / 2;
      const y = Math.floor(i / cols) * ch + PAD + gh / 2;
      const m = ctx.measureText(g);
      const sx = m.width > gw * 1.02 ? (gw * 1.02) / m.width : 1; // squeeze wide fallback glyphs
      // Full block characters should fill the whole box
      if (g === '█') {
        ctx.fillRect(x - gw / 2, y - gh / 2, gw, gh);
        return;
      }
      ctx.save();
      ctx.translate(x, y + F * 0.04);
      ctx.scale(sx, 1);
      ctx.fillText(g, 0, 0);
      ctx.restore();
    });
  };

  draw(all);
  let img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

  let ramp = list;
  if (sortByDensity) {
    const coverage = list.map((_, i) => {
      const x0 = (i % cols) * cw, y0 = Math.floor(i / cols) * ch;
      let sum = 0;
      for (let y = y0; y < y0 + ch; y++) {
        for (let x = x0; x < x0 + cw; x++) sum += img[(y * canvas.width + x) * 4 + 3];
      }
      return sum;
    });
    const order = list.map((_, i) => i).sort((a, b) => coverage[a] - coverage[b] || a - b);
    ramp = order.map((i) => list[i]);
    draw([...ramp, ...EDGE_GLYPHS]);
    img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  } else if (ramp[0] !== ' ' && list.includes(' ')) {
    // keep the author's order, but space always means "no ink"
    ramp = [' ', ...list.filter((c) => c !== ' ')];
    draw([...ramp, ...EDGE_GLYPHS]);
    img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  }

  const alpha = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = img[i * 4 + 3];

  return {
    canvas, alpha, width: canvas.width, height: canvas.height,
    ramp, glyphs: [...ramp, ...EDGE_GLYPHS], levels: ramp.length, edgeBase: ramp.length,
    aspect, cols, cellW: cw, cellH: ch, glyphW: gw, glyphH: gh, pad: PAD,
  };
}
