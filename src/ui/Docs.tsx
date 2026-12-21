import { SHORTCUTS } from './Shortcuts';

const SECTIONS = [
  { id: 'start', title: 'Quick start' },
  { id: 'workspace-guide', title: 'Workspace' },
  { id: 'reference', title: 'Settings reference' },
  { id: 'engine', title: 'How the engine works' },
  { id: 'export', title: 'Export' },
  { id: 'keys', title: 'Keyboard shortcuts' },
  { id: 'limits', title: 'Privacy and limits' },
];

const REF: [string, string][] = [
  ['Character set', 'The characters used, from least ink to most. Presets cover standard ASCII, a 70-step dense ramp, block shading, binary and half-width katakana. Custom accepts up to 200 of your own.'],
  ['Order by ink density', 'Renders each glyph, measures how much of its cell it fills and sorts the set. Turn it off to keep the order you typed.'],
  ['Density (columns)', 'How many characters across. Rows follow from the media’s aspect ratio and the cell shape, so pictures never stretch.'],
  ['Font size, spacing, line spacing', 'The size of each cell at 100% zoom. These set the export size and change the cell shape, which changes the number of rows.'],
  ['Contrast, brightness, gamma', 'Applied in that order to each cell’s brightness before it picks a character. Gamma below 1 opens up shadows.'],
  ['Invert', 'Swaps light and dark. Use it for dark text on a light background.'],
  ['Edge detection', 'A Sobel filter at twice the grid resolution brightens outlines. With directional strokes on, strong edges are drawn with | / - \\ following their direction.'],
  ['Dithering', 'Spreads rounding error between neighbouring cells. It matters most with short sets like Binary or Blocks. Floyd–Steinberg is smooth, Atkinson is high-contrast, Bayer gives a regular pattern.'],
  ['Image smoothing', 'On: each cell averages its pixels. Off: each cell takes one pixel, for a sharper, aliased look.'],
  ['Glow', 'A soft halo around each character, drawn from a blurred level of the glyph atlas.'],
  ['Color modes', 'Mono uses one character color. Grayscale, Green, Amber and Palette color by brightness. Original takes each cell’s own color from the media.'],
  ['Motion', 'Reveal plays when media loads. Morph dissolves between results when you change a setting. Flicker swaps random characters for their neighbours. The lens brightens characters under the pointer. Intensity scales all of them.'],
];

export function Docs() {
  return (
    <main className="mx-auto grid max-w-[1320px] gap-10 px-[max(4vw,16px)] py-[clamp(32px,5vw,64px)] lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Documentation sections" className="lg:sticky lg:top-[88px] lg:self-start">
        <div className="flex gap-1 overflow-x-auto pb-2 scroll-thin lg:flex-col lg:overflow-visible">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" onClick={() => document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="flex-none whitespace-nowrap rounded-md px-3 py-2 text-left text-[14px] text-dim transition-colors hover:bg-white/5 hover:text-ink">{s.title}</button>
          ))}
        </div>
      </nav>
      <article className="docs min-w-0">
        <h1 className="m-0 text-[clamp(32px,4.4vw,52px)] font-semibold leading-[1.05] tracking-[-0.02em] text-white">Documentation</h1>
        <p className="mt-3 text-[17px]">Everything runs in your browser. Your files are decoded, converted and encoded on this device and are never uploaded.</p>

        <section id="start" className="mt-12">
          <h2>Quick start</h2>
          <ol className="m-0 grid gap-3 p-0 sm:grid-cols-3">
            {[
              ['Drop a file', 'Drag a PNG, JPG, WEBP, MP4, MOV or WEBM onto the hero or the workspace, or press U.'],
              ['Tune it live', 'Every control in the Adjust panel updates the preview at once. Ctrl+Z undoes a change.'],
              ['Export', 'Press E for PNG, SVG or TXT of the frame, or WebM and MP4 of a whole clip.'],
            ].map(([t, d], i) => (
              <li key={t} className="list-none rounded-xl bg-panel p-4 hairline">
                <div className="font-mono text-[13px] text-faint">step {i + 1}</div>
                <div className="mt-1 text-[16px] font-medium text-ink">{t}</div>
                <p className="mt-1 text-[14px]">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="workspace-guide" className="mt-14">
          <h2>Workspace</h2>
          <p>The preview has three modes: <code>ASCII</code>, <code>Split</code> and <code>Original</code>. In Split, drag the white handle to compare the two. Drag anywhere else to pan. Zoom with the toolbar, <code>Ctrl</code> + scroll, a pinch, or <code>+</code> and <code>−</code>. Double-click switches between fit and 100%, where one character is drawn at its font size.</p>
          <p>For video, the bar below the preview plays, pauses, steps frame by frame, scrubs, loops, mutes and changes speed. The ASCII follows the video element frame by frame, so sound and picture stay in sync.</p>
          <p>The camera button saves the current frame to the Gallery for this session.</p>
        </section>

        <section id="reference" className="mt-14">
          <h2>Settings reference</h2>
          <dl className="m-0 divide-y divide-white/[0.06] rounded-xl bg-panel hairline">
            {REF.map(([k, v]) => (
              <div key={k} className="grid gap-1 p-4 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-6">
                <dt className="text-[14.5px] font-medium text-ink">{k}</dt>
                <dd className="m-0 text-[14.5px] text-[#b4b4ba]">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="engine" className="mt-14">
          <h2>How the engine works</h2>
          <div className="mt-4 grid gap-2 md:grid-cols-5">
            {[
              ['Sample', 'The frame is drawn into a small canvas at twice the grid size.'],
              ['Worker', 'Pixels go to a Web Worker without copying: tone curve, Sobel edges, dithering.'],
              ['Map', 'Each cell gets a character index and a color.'],
              ['Upload', 'Two small textures go to the GPU, alongside a mipmapped glyph atlas.'],
              ['Draw', 'One WebGL2 pass draws every character, plus flicker, reveal and glow.'],
            ].map(([t, d], i) => (
              <div key={t} className="relative rounded-xl bg-panel p-4 hairline">
                <div className="font-mono text-[13px] text-white">{t}</div>
                <p className="mt-1.5 text-[13.5px] leading-snug">{d}</p>
                {i < 4 && <span aria-hidden="true" className="absolute -right-2 top-1/2 z-10 hidden -translate-y-1/2 font-mono text-faint md:block">→</span>}
              </div>
            ))}
          </div>
          <p className="mt-4">During playback, conversion is driven by <code>requestVideoFrameCallback</code>, so each decoded frame is converted once. If the worker is still busy, only the newest frame waits; older ones are dropped. That keeps the ASCII from lagging behind the sound. When paused, nothing is converted until you scrub or change a setting.</p>
        </section>

        <section id="export" className="mt-14">
          <h2>Export</h2>
          <ul>
            <li><strong className="text-ink">PNG</strong>: drawn by the same GPU renderer at 0.5× to 4×, up to 8192 px a side, with an optional transparent background.</li>
            <li><strong className="text-ink">SVG</strong>: real text, one line per row, with each character placed exactly and colored runs grouped.</li>
            <li><strong className="text-ink">TXT</strong>: plain characters. The Copy button puts them on the clipboard.</li>
            <li><strong className="text-ink">WebM and MP4</strong>: where WebCodecs is available, every frame is decoded, converted and encoded at the chosen frame rate, faster than real time, and the original audio is kept when the format allows it. Elsewhere the clip is recorded in real time with MediaRecorder, without audio. Video is limited to 3840 × 2160.</li>
          </ul>
        </section>

        <section id="keys" className="mt-14">
          <h2>Keyboard shortcuts</h2>
          <div className="grid gap-x-8 sm:grid-cols-2">
            {SHORTCUTS.map(([k, d]) => (
              <div key={d} className="flex items-center justify-between gap-4 border-b border-white/[0.06] py-2.5">
                <span className="text-[14.5px] text-[#b4b4ba]">{d}</span>
                <span className="flex flex-none gap-1">{k.split(' ').map((x) => <kbd key={x} className="kbd">{x}</kbd>)}</span>
              </div>
            ))}
          </div>
        </section>

        <section id="limits" className="mt-14">
          <h2>Privacy and limits</h2>
          <p>Nothing you open is sent anywhere. Settings and saved frames are kept in this tab’s session storage and are cleared when the session ends, or sooner from Settings.</p>
          <p>Which videos play depends on your browser’s decoders. HEVC MOV files from phones may not play in Chrome or Firefox; convert them to H.264 MP4 if needed. Very long or 4K clips export slowly at high resolutions.</p>
        </section>
      </article>
    </main>
  );
}
