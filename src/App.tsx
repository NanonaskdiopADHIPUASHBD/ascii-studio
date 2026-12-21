import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo } from 'react';
import { isTyping } from './lib/format';
import { pickFile, studio } from './lib/studio';
import { useStudio, type Route } from './state/store';
import { Docs } from './ui/Docs';
import { ExportDialog } from './ui/ExportDialog';
import { Gallery } from './ui/Gallery';
import { Hero } from './ui/Hero';
import { Nav } from './ui/Nav';
import { Prefs } from './ui/Prefs';
import { ShortcutsDialog } from './ui/Shortcuts';
import { Toasts } from './ui/Toasts';
import { saveSnapshot, toggleFullscreen, Workspace } from './ui/Workspace';

const ROUTES: Record<string, Route> = { '': 'studio', workspace: 'studio', gallery: 'gallery', docs: 'docs', prefs: 'prefs' };

function readHash(): { route: Route; scroll: boolean } {
  const h = location.hash.replace('#', '');
  return { route: ROUTES[h] ?? 'studio', scroll: h === 'workspace' };
}

function Grain() {
  const url = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }, []);
  const animate = useStudio((s) => s.settings.animate);
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] overflow-hidden opacity-[0.045] mix-blend-screen">
      <div className={`absolute -inset-[10%] ${animate ? 'grain' : ''}`} style={{ backgroundImage: `url(${url})` }} />
    </div>
  );
}

/** The workspace may still be mounting after a route change, so keep trying briefly. */
function scrollToWorkspace(tries = 30) {
  const el = document.getElementById('workspace');
  if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (tries > 0) setTimeout(() => scrollToWorkspace(tries - 1), 50);
}

export default function App() {
  const route = useStudio((s) => s.route);
  const grain = useStudio((s) => s.prefs.grain);

  useEffect(() => {
    const sync = () => {
      const { route, scroll } = readHash();
      const prev = useStudio.getState().route;
      useStudio.getState().setRoute(route);
      if (scroll) scrollToWorkspace();
      else if (prev !== route) window.scrollTo({ top: 0 });
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStudio.getState();
      const c = studio();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        if (isTyping(e.target)) return;
        e.preventDefault();
        if (e.shiftKey) st.redo(); else st.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') { if (!isTyping(e.target)) { e.preventDefault(); st.redo(); } return; }
      if (mod || e.altKey || isTyping(e.target)) return;
      if (e.key === 'Escape') { st.setExportOpen(false); st.setShortcutsOpen(false); return; }
      if (st.exportOpen || st.shortcutsOpen) return;
      const onRange = (e.target as HTMLElement)?.tagName === 'INPUT' && (e.target as HTMLInputElement).type === 'range';
      const status = c.getStatus();
      const inStudio = st.route === 'studio';
      const k = e.key;
      const act = (fn: () => void) => { e.preventDefault(); fn(); };
      if (k === '?') return act(() => st.setShortcutsOpen(true));
      if (k === 'u' || k === 'U') return act(() => pickFile((ok) => ok && (location.hash = '#workspace')));
      if (k === 'a' || k === 'A') return act(() => { st.set({ animate: !st.settings.animate }); st.toast(`Animation ${st.settings.animate ? 'off' : 'on'}.`); });
      if (!inStudio || !status.hasMedia) return;
      if (k === ' ' || k === 'k') { if ((e.target as HTMLElement)?.tagName === 'BUTTON') return; return act(() => c.toggle()); }
      if (!onRange && (k === 'ArrowLeft' || k === 'ArrowRight') && status.kind === 'video') {
        const d = k === 'ArrowLeft' ? -1 : 1;
        return act(() => (e.shiftKey ? c.step(d) : c.seek(status.time + d * 5)));
      }
      const map: Record<string, () => void> = {
        r: () => c.restart(), l: () => c.setLoop(!status.loop), m: () => c.setMuted(!status.muted),
        '1': () => st.setViewMode('ascii'), '2': () => st.setViewMode('split'), '3': () => st.setViewMode('original'),
        o: () => st.setViewMode(st.viewMode === 'original' ? 'ascii' : 'original'),
        f: toggleFullscreen, '+': () => c.zoomBy(1.25), '=': () => c.zoomBy(1.25), '-': () => c.zoomBy(0.8), '0': () => c.fit(),
        e: () => st.setExportOpen(true), s: saveSnapshot,
      };
      const fn = map[k.toLowerCase()] ?? map[k];
      if (fn) act(fn);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="min-h-full bg-black">
      <Nav />
      <AnimatePresence mode="wait">
        <motion.div key={route} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}>
          {route === 'studio' && (
            <>
              <Hero onLoaded={() => { location.hash = '#workspace'; scrollToWorkspace(); }} />
              <Workspace />
            </>
          )}
          {route === 'gallery' && <Gallery />}
          {route === 'docs' && <Docs />}
          {route === 'prefs' && <Prefs />}
        </motion.div>
      </AnimatePresence>
      <footer className="border-t border-line bg-black">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-[max(2vw,16px)] py-6 text-[13px] text-faint">
          <span className="font-mono text-dim">ASCII.STUDIO</span>
          <span>Runs entirely in your browser. No uploads.</span>
          <button type="button" className="h-10 rounded-md px-2 hover:text-ink" onClick={() => useStudio.getState().setShortcutsOpen(true)}>Keyboard shortcuts <kbd className="kbd ml-1">?</kbd></button>
        </div>
      </footer>
      <ExportDialog />
      <ShortcutsDialog />
      <Toasts />
      {grain && <Grain />}
    </div>
  );
}
