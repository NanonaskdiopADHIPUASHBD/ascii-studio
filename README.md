# ASCII.STUDIO

A browser studio that turns images and videos into live ASCII art. Drop in a PNG, JPG, WEBP, MP4, MOV or WEBM file, tune it in real time, compare it with the original, and export PNG, SVG, TXT, WebM or MP4. Everything runs on the device; nothing is uploaded.

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check and build to dist/
npm run preview  # serve the build
```

The build uses relative paths (`base: './'`), so `dist/` can be hosted from any folder.

## Features

- **Video engine**: conversion follows `requestVideoFrameCallback`, so each decoded frame is converted once and stays in sync with the audio. Play, pause, frame step, scrub, loop, mute and speed controls.
- **Web Worker conversion**: tone curve (contrast, brightness, gamma, invert), Sobel edge detection with optional directional strokes, Floyd–Steinberg, Atkinson or Bayer dithering, and six color modes. Pixel buffers are transferred, not copied, and only the newest frame waits while the worker is busy.
- **WebGL2 renderer**: one full-screen pass draws every character from a mipmapped glyph atlas, so cost doesn't grow with grid size. Reveal, morph, flicker, glow and a cursor lens run in the shader.
- **Workspace**: ASCII, split and original views, zoom and pan, pinch zoom, fullscreen, undo and redo, settings kept for the session, keyboard shortcuts (`?` lists them).
- **Export**: PNG (up to 8192 px, optional transparency), SVG (positioned text with colored runs), TXT, and WebM or MP4. Video uses WebCodecs through [Mediabunny](https://mediabunny.dev) for frame-accurate encoding that keeps the original audio where the format allows, and falls back to real-time MediaRecorder elsewhere.

## Layout

```
src/engine/        conversion engine, no React
  process.ts         pixels → character indices and colors (pure)
  ascii.worker.ts    Web Worker wrapper around process.ts
  workerClient.ts    one-frame-in-flight scheduling, main-thread fallback
  atlas.ts           glyph atlas and ink-density sorting
  renderer.ts        WebGL2 glyph renderer
  controller.ts      media source, sampling, view transform, render loop
  exporters.ts       PNG, SVG, TXT, WebM and MP4
src/state/store.ts   settings with undo history, preferences, session storage
src/ui/              React components (Tailwind CSS, Framer Motion)
public/samples/      sample media, rendered by scripts/render-samples.py
```

## Sample media

The clip and images in `public/samples/` were rendered procedurally for this project by `scripts/render-samples.py` (NumPy, Pillow and ffmpeg):

```bash
python3 scripts/render-samples.py public/samples
```

## Browser support

Needs WebGL2. MP4 export needs a browser that can encode H.264 (Chrome, Edge, Safari). Without WebCodecs, video exports are recorded in real time and without audio.
