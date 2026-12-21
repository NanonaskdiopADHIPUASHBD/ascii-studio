import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { prepareDownloads } from './lib/download';
import { openSample, studio } from './lib/studio';
import { hydrate, persisted, readSession, useStudio, type Persisted } from './state/store';
import { SAMPLES } from './ui/Gallery';

function start(data: unknown) {
  const hot = (data && typeof data === 'object' ? data : {}) as Persisted;
  hydrate(Object.keys(hot).length ? hot : readSession());
  window.claude?.hot?.snapshot?.(() => persisted());
  prepareDownloads();
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

  // Open mid-use: the sample clip plays, muted and looping, until the viewer drops their own file.
  const c = studio();
  if (useStudio.getState().prefs.autoplaySample) {
    const s = SAMPLES[0];
    openSample(s.file, s.name).then((ok) => { if (ok && c.getStatus().name === s.name) c.play(); });
  }
}

const h = window.claude?.hot;
if (h?.ready) h.ready(start);
else start(h?.data ?? {});
