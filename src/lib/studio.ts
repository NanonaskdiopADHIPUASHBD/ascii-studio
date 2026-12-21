import { StudioController } from '../engine/controller';
import { useStudio } from '../state/store';

// One controller for the whole app, so media survives view changes.
let ctrl: StudioController | null = null;

export function studio(): StudioController {
  if (!ctrl) {
    const st = useStudio.getState();
    ctrl = new StudioController(st.settings);
    ctrl.maxVideoCols = st.prefs.maxVideoCols;
    ctrl.dprCap = st.prefs.dprCap;
    ctrl.processor.useWorker = st.prefs.useWorker;
    ctrl.onError = (m) => useStudio.getState().toast(m, 'error');
    useStudio.subscribe((s, p) => {
      if (s.settings !== p.settings) ctrl!.setSettings(s.settings);
      if (s.prefs !== p.prefs) {
        ctrl!.maxVideoCols = s.prefs.maxVideoCols;
        if (s.prefs.dprCap !== ctrl!.dprCap) { ctrl!.dprCap = s.prefs.dprCap; window.dispatchEvent(new Event('resize')); }
        if (s.prefs.useWorker !== p.prefs.useWorker) ctrl!.setUseWorker(s.prefs.useWorker);
        if (s.prefs.maxVideoCols !== p.prefs.maxVideoCols) ctrl!.requestSample();
      }
    });
  }
  return ctrl;
}

export async function openFile(file: File) {
  const c = studio();
  const toast = useStudio.getState().toast;
  if (file.size > 2 * 1024 ** 3) {
    toast('That file is over 2 GB. Large files may fail to load in the browser.', 'info');
  }
  try {
    await c.load(file, file.name);
    useStudio.getState().setViewMode(useStudio.getState().viewMode);
    return true;
  } catch (e) {
    toast((e as Error).message, 'error');
    return false;
  }
}

export async function openSample(url: string, name: string) {
  const toast = useStudio.getState().toast;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Sample could not be loaded.');
    const blob = await res.blob();
    await studio().load(blob, name, url.endsWith('.mp4') ? 'video' : 'image');
    return true;
  } catch (e) {
    toast((e as Error).message, 'error');
    return false;
  }
}

export const ACCEPT = 'image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,.mov,.m4v';

/** Opens the system file picker; works from any click handler. */
export function pickFile(onDone?: (ok: boolean) => void) {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = ACCEPT;
  i.style.display = 'none';
  document.body.appendChild(i);
  i.onchange = async () => {
    const f = i.files?.[0];
    i.remove();
    if (!f) return;
    const ok = await openFile(f);
    onDone?.(ok);
  };
  i.click();
  setTimeout(() => i.isConnected && !i.files?.length && i.remove(), 120000);
}
