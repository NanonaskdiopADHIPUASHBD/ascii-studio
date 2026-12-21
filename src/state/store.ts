import { create } from 'zustand';
import { DEFAULT_SETTINGS } from '../engine/charsets';
import type { Settings } from '../engine/types';

export type ViewMode = 'ascii' | 'split' | 'original';
export type Route = 'studio' | 'gallery' | 'docs' | 'prefs';

export interface Prefs {
  maxVideoCols: number;
  useWorker: boolean;
  dprCap: number;
  stats: boolean;
  grain: boolean;
  autoplaySample: boolean;
}

export interface Snapshot {
  id: string;
  name: string;
  when: string;
  text: string;
  thumb: string;
  cols: number;
  rows: number;
  settings: Settings;
}

export interface Toast { id: number; msg: string; kind: 'info' | 'error' | 'ok' }

export const DEFAULT_PREFS: Prefs = {
  maxVideoCols: 240,
  useWorker: true,
  dprCap: 2,
  stats: true,
  grain: true,
  autoplaySample: true,
};

const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Persisted {
  settings?: Partial<Settings>;
  prefs?: Partial<Prefs>;
  viewMode?: ViewMode;
  split?: number;
  gallery?: Snapshot[];
}

interface State {
  settings: Settings;
  past: Settings[];
  future: Settings[];
  lastKeys: string;
  lastAt: number;
  prefs: Prefs;
  viewMode: ViewMode;
  split: number;
  gallery: Snapshot[];
  toasts: Toast[];
  exportOpen: boolean;
  shortcutsOpen: boolean;
  route: Route;
  set: (p: Partial<Settings>) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
  setPrefs: (p: Partial<Prefs>) => void;
  setViewMode: (m: ViewMode) => void;
  setSplit: (v: number) => void;
  addSnapshot: (s: Snapshot) => void;
  removeSnapshot: (id: string) => void;
  clearSession: () => void;
  toast: (msg: string, kind?: Toast['kind']) => void;
  dismiss: (id: number) => void;
  setExportOpen: (v: boolean) => void;
  setShortcutsOpen: (v: boolean) => void;
  setRoute: (r: Route) => void;
}

let toastId = 0;
const HISTORY = 100;

export const useStudio = create<State>((set, get) => ({
  settings: { ...DEFAULT_SETTINGS, animate: !reduced },
  past: [],
  future: [],
  lastKeys: '',
  lastAt: 0,
  prefs: { ...DEFAULT_PREFS },
  viewMode: 'ascii',
  split: 50,
  gallery: [],
  toasts: [],
  exportOpen: false,
  shortcutsOpen: false,
  route: 'studio',

  // Rapid edits to the same control (a slider drag) collapse into one undo step.
  set: (p) => {
    const { settings, past, lastKeys, lastAt } = get();
    const keys = Object.keys(p).sort().join(',');
    const changed = (Object.keys(p) as (keyof Settings)[]).some((k) => JSON.stringify(p[k]) !== JSON.stringify(settings[k]));
    if (!changed) return;
    const now = performance.now();
    const coalesce = keys === lastKeys && now - lastAt < 700 && past.length > 0;
    set({
      settings: { ...settings, ...p },
      past: coalesce ? past : [...past, settings].slice(-HISTORY),
      future: [],
      lastKeys: keys,
      lastAt: now,
    });
  },
  undo: () => {
    const { past, settings, future } = get();
    if (!past.length) return;
    set({ settings: past[past.length - 1], past: past.slice(0, -1), future: [settings, ...future], lastKeys: '' });
  },
  redo: () => {
    const { past, settings, future } = get();
    if (!future.length) return;
    set({ settings: future[0], future: future.slice(1), past: [...past, settings], lastKeys: '' });
  },
  reset: () => {
    const { settings, past } = get();
    set({ settings: { ...DEFAULT_SETTINGS, animate: settings.animate }, past: [...past, settings].slice(-HISTORY), future: [], lastKeys: '' });
  },
  setPrefs: (p) => set({ prefs: { ...get().prefs, ...p } }),
  setViewMode: (viewMode) => set({ viewMode }),
  setSplit: (split) => set({ split: Math.max(0, Math.min(100, split)) }),
  addSnapshot: (s) => set({ gallery: [s, ...get().gallery].slice(0, 24) }),
  removeSnapshot: (id) => set({ gallery: get().gallery.filter((g) => g.id !== id) }),
  clearSession: () => set({ gallery: [], settings: { ...DEFAULT_SETTINGS }, past: [], future: [], prefs: { ...DEFAULT_PREFS } }),
  toast: (msg, kind = 'info') => {
    const id = ++toastId;
    set({ toasts: [...get().toasts, { id, msg, kind }].slice(-4) });
    setTimeout(() => get().dismiss(id), kind === 'error' ? 6500 : 3800);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  setRoute: (route) => set({ route }),
}));

// ---------- session persistence ----------
const KEY = 'ascii.studio.session.v1';

export function readSession(): Persisted {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Persisted) : {};
  } catch {
    return {};
  }
}

export function hydrate(data: Persisted) {
  const st = useStudio.getState();
  useStudio.setState({
    settings: { ...st.settings, ...(data.settings ?? {}) },
    prefs: { ...st.prefs, ...(data.prefs ?? {}) },
    viewMode: data.viewMode ?? st.viewMode,
    split: typeof data.split === 'number' ? data.split : st.split,
    gallery: Array.isArray(data.gallery) ? data.gallery : st.gallery,
  });
}

export function persisted(): Persisted {
  const { settings, prefs, viewMode, split, gallery } = useStudio.getState();
  return { settings, prefs, viewMode, split, gallery };
}

let timer = 0;
useStudio.subscribe(() => {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const data = persisted();
    try {
      sessionStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // storage full: keep settings, drop the heaviest thumbnails
      try { sessionStorage.setItem(KEY, JSON.stringify({ ...data, gallery: data.gallery?.slice(0, 4) })); } catch { /* unavailable */ }
    }
  }, 250);
});
