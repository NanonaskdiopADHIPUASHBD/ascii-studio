import type { GlyphAtlas } from './atlas';
import type { FrameResult, Layout } from './types';

// WebGL2 glyph renderer. One full-screen triangle; the fragment shader finds the cell under
// each pixel, looks the character up in a mipmapped glyph atlas and tints it. Cost is
// independent of grid size, so dense grids and video stay smooth.

const VS = `#version 300 es
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uChars, uColors, uPChars, uPColors, uAtlas;
uniform vec2 uGrid, uCell, uGlyph, uOffset, uAtlasCell, uAtlasGlyph, uAtlasSize, uMouse;
uniform float uScale, uViewH, uAtlasCols, uAtlasPad, uLevels, uTime, uReveal, uMorph, uFlicker, uGlow, uLens, uLensR;
uniform vec4 uBg;
out vec4 o;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

void main(){
  vec2 frag = vec2(gl_FragCoord.x, uViewH - gl_FragCoord.y);
  vec2 p = frag / uScale + uOffset;
  vec2 size = uGrid * uCell;
  if (p.x < 0.0 || p.y < 0.0 || p.x >= size.x || p.y >= size.y) { o = vec4(0.0); return; }
  ivec2 cell = ivec2(floor(p / uCell));
  cell = min(cell, ivec2(uGrid) - 1);
  vec2 inCell = p - vec2(cell) * uCell;
  vec2 local = (inCell - (uCell - uGlyph) * 0.5) / uGlyph;
  float h = hash(vec2(cell));
  float idx = floor(texelFetch(uChars, cell, 0).r * 255.0 + 0.5);
  vec3 col = texelFetch(uColors, cell, 0).rgb;

  if (uMorph < 1.0) {
    float t = h * 0.75 + (float(cell.x) / uGrid.x) * 0.25;
    if (t > uMorph) {
      idx = floor(texelFetch(uPChars, cell, 0).r * 255.0 + 0.5);
      col = texelFetch(uPColors, cell, 0).rgb;
    }
  }

  float vis = 1.0;
  if (uReveal < 1.0) {
    float t = (float(cell.y) / uGrid.y) * 0.6 + h * 0.4;
    float r = uReveal * 1.3 - t;
    if (r < 0.0) vis = 0.0;
    else if (r < 0.3) {
      float sh = hash(vec2(cell) + floor(uTime * 30.0));
      idx = floor(sh * uLevels);
      vis = 0.35 + r / 0.3 * 0.65;
      col = mix(col, vec3(1.0), 0.6 * (1.0 - r / 0.3));
    }
  }

  if (uFlicker > 0.0 && idx < uLevels) {
    float fh = hash(vec2(cell) * 1.37 + floor(uTime * 9.0) * 0.731);
    if (fh < uFlicker) {
      idx = clamp(idx + (fh < uFlicker * 0.5 ? 1.0 : -1.0), 0.0, uLevels - 1.0);
      col *= 0.8 + 0.4 * fract(fh * 91.7);
    }
  }

  if (uLens > 0.0) {
    float d = distance(frag, uMouse);
    float l = uLens * (1.0 - smoothstep(uLensR * 0.15, uLensR, d));
    col = mix(col, vec3(1.0), l * 0.45);
    if (l > 0.25 && idx < uLevels && idx > 0.0) idx = min(uLevels - 1.0, idx + 1.0);
  }

  float a = 0.0, g = 0.0;
  float padF = uAtlasPad / uAtlasGlyph.x;
  if (all(greaterThan(local, vec2(-padF))) && all(lessThan(local, vec2(1.0 + padF)))) {
    vec2 gi = vec2(mod(idx, uAtlasCols), floor(idx / uAtlasCols));
    vec2 auv = (gi * uAtlasCell + uAtlasPad + local * uAtlasGlyph) / uAtlasSize;
    vec2 dl = (uAtlasGlyph / uAtlasSize) / (uGlyph * uScale);
    vec2 dx = vec2(dl.x, 0.0), dy = vec2(0.0, dl.y);
    a = textureGrad(uAtlas, auv, dx, dy).r;
    if (uGlow > 0.0) g = textureGrad(uAtlas, auv, dx * 7.0, dy * 7.0).r;
  }
  float ink = a * vis;
  float halo = clamp(g * uGlow * 0.9 * vis, 0.0, 1.0) * (1.0 - ink);
  vec4 bg = vec4(uBg.rgb * uBg.a, uBg.a);
  vec4 res = vec4(col * ink, ink) + bg * (1.0 - ink);
  res += vec4(col * halo, halo * (1.0 - uBg.a));
  o = clamp(res, 0.0, 1.0);
}`;

export interface DrawState {
  layout: Layout;
  scale: number; // device px per content px
  offsetX: number;
  offsetY: number;
  bg: [number, number, number, number];
  levels: number;
  glow: number;
  time: number;
  reveal: number;
  morph: number;
  flicker: number;
  lens: number;
  lensRadius: number; // device px
  mouseX: number; // device px within the canvas
  mouseY: number;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;

export class GlyphRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private prog!: WebGLProgram;
  private u!: Uniforms;
  private tex: { chars: WebGLTexture; colors: WebGLTexture }[] = [];
  private cur = 0;
  private atlasTex: WebGLTexture | null = null;
  private atlas: GlyphAtlas | null = null;
  private grid = { cols: 0, rows: 0 };
  lost = false;

  constructor(canvas: HTMLCanvasElement, opts: { preserve?: boolean } = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: !!opts.preserve, powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.init();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.tex = [];
      this.atlasTex = null;
      this.grid = { cols: 0, rows: 0 };
      this.init();
      if (this.atlas) this.setAtlas(this.atlas);
    });
  }

  private init() {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader error: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program error: ' + gl.getProgramInfoLog(p));
    this.prog = p;
    gl.useProgram(p);
    const names = ['uChars', 'uColors', 'uPChars', 'uPColors', 'uAtlas', 'uGrid', 'uCell', 'uGlyph', 'uOffset', 'uAtlasCell',
      'uAtlasGlyph', 'uAtlasSize', 'uMouse', 'uScale', 'uViewH', 'uAtlasCols', 'uAtlasPad', 'uLevels', 'uTime', 'uReveal',
      'uMorph', 'uFlicker', 'uGlow', 'uLens', 'uLensR', 'uBg'];
    this.u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
    ['uChars', 'uColors', 'uPChars', 'uPColors', 'uAtlas'].forEach((n, i) => gl.uniform1i(this.u[n], i));
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  private makeTex(filter: number) {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  setAtlas(a: GlyphAtlas) {
    const gl = this.gl;
    this.atlas = a;
    if (!this.atlasTex) this.atlasTex = this.makeTex(gl.LINEAR_MIPMAP_LINEAR);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, a.width, a.height, 0, gl.RED, gl.UNSIGNED_BYTE, a.alpha);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** Upload a converted frame. With keepPrevious the old frame stays available for the morph transition. */
  upload(r: FrameResult, keepPrevious: boolean) {
    const gl = this.gl;
    if (this.lost) return;
    const resized = r.cols !== this.grid.cols || r.rows !== this.grid.rows;
    if (resized || this.tex.length < 2) {
      this.tex.forEach((t) => { gl.deleteTexture(t.chars); gl.deleteTexture(t.colors); });
      this.tex = [0, 1].map(() => {
        const chars = this.makeTex(gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, r.cols, r.rows, 0, gl.RED, gl.UNSIGNED_BYTE, r.chars);
        const colors = this.makeTex(gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, r.cols, r.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, r.colors);
        return { chars, colors };
      });
      this.grid = { cols: r.cols, rows: r.rows };
      this.cur = 0;
      return;
    }
    if (keepPrevious) this.cur = 1 - this.cur;
    const t = this.tex[this.cur];
    gl.bindTexture(gl.TEXTURE_2D, t.chars);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, r.cols, r.rows, gl.RED, gl.UNSIGNED_BYTE, r.chars);
    gl.bindTexture(gl.TEXTURE_2D, t.colors);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, r.cols, r.rows, gl.RGBA, gl.UNSIGNED_BYTE, r.colors);
    if (!keepPrevious) {
      const p = this.tex[1 - this.cur];
      gl.bindTexture(gl.TEXTURE_2D, p.chars);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, r.cols, r.rows, gl.RED, gl.UNSIGNED_BYTE, r.chars);
      gl.bindTexture(gl.TEXTURE_2D, p.colors);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, r.cols, r.rows, gl.RGBA, gl.UNSIGNED_BYTE, r.colors);
    }
  }

  get hasFrame() {
    return this.tex.length === 2 && !!this.atlas;
  }

  resize(w: number, h: number) {
    w = Math.max(1, Math.round(w));
    h = Math.max(1, Math.round(h));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  draw(s: DrawState) {
    const gl = this.gl;
    if (this.lost || !this.hasFrame || !this.atlas) return;
    const a = this.atlas;
    const u = this.u;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    const cur = this.tex[this.cur], prev = this.tex[1 - this.cur];
    [cur.chars, cur.colors, prev.chars, prev.colors, this.atlasTex].forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    const L = s.layout;
    gl.uniform2f(u.uGrid, this.grid.cols, this.grid.rows);
    gl.uniform2f(u.uCell, L.cellW, L.cellH);
    gl.uniform2f(u.uGlyph, L.glyphW, L.glyphH);
    gl.uniform2f(u.uOffset, s.offsetX, s.offsetY);
    gl.uniform2f(u.uAtlasCell, a.cellW, a.cellH);
    gl.uniform2f(u.uAtlasGlyph, a.glyphW, a.glyphH);
    gl.uniform2f(u.uAtlasSize, a.width, a.height);
    gl.uniform2f(u.uMouse, s.mouseX, s.mouseY);
    gl.uniform1f(u.uScale, s.scale);
    gl.uniform1f(u.uViewH, this.canvas.height);
    gl.uniform1f(u.uAtlasCols, a.cols);
    gl.uniform1f(u.uAtlasPad, a.pad);
    gl.uniform1f(u.uLevels, s.levels);
    gl.uniform1f(u.uTime, s.time);
    gl.uniform1f(u.uReveal, s.reveal);
    gl.uniform1f(u.uMorph, s.morph);
    gl.uniform1f(u.uFlicker, s.flicker);
    gl.uniform1f(u.uGlow, s.glow);
    gl.uniform1f(u.uLens, s.lens);
    gl.uniform1f(u.uLensR, s.lensRadius);
    gl.uniform4f(u.uBg, s.bg[0], s.bg[1], s.bg[2], s.bg[3]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Frees GPU memory. Off-screen renderers also release their context so they never crowd out the preview's. */
  dispose(releaseContext = true) {
    const gl = this.gl;
    this.tex.forEach((t) => { gl.deleteTexture(t.chars); gl.deleteTexture(t.colors); });
    if (this.atlasTex) gl.deleteTexture(this.atlasTex);
    this.tex = [];
    this.atlasTex = null;
    this.grid = { cols: 0, rows: 0 };
    if (releaseContext) gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
