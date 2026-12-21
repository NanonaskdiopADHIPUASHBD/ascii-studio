import { AnimatePresence, motion } from 'framer-motion';
import { useStudio } from '../state/store';
import { IconButton } from './controls';

export const SHORTCUTS: [string, string][] = [
  ['Space', 'Play or pause'],
  ['← →', 'Seek 5 seconds'],
  ['Shift ←', 'Previous frame'],
  ['Shift →', 'Next frame'],
  ['R', 'Restart video'],
  ['L', 'Toggle loop'],
  ['M', 'Mute or unmute'],
  ['1', 'ASCII view'],
  ['2', 'Split view'],
  ['3', 'Original view'],
  ['O', 'Toggle original'],
  ['F', 'Fullscreen'],
  ['+ −', 'Zoom in or out'],
  ['0', 'Fit to view'],
  ['Ctrl Z', 'Undo'],
  ['Ctrl Shift Z', 'Redo'],
  ['E', 'Export'],
  ['S', 'Save snapshot'],
  ['U', 'Open a file'],
  ['A', 'Animation on or off'],
  ['?', 'Show shortcuts'],
];

export function ShortcutsDialog() {
  const open = useStudio((s) => s.shortcutsOpen);
  const setOpen = useStudio((s) => s.setShortcutsOpen);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-3 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="keys-title" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 8, opacity: 0 }}
            className="max-h-[calc(100dvh-24px)] w-full max-w-[640px] overflow-y-auto rounded-xl bg-panel p-5 shadow-[0_0_0_1px_rgba(255,255,255,0.1)] scroll-thin">
            <div className="flex items-center justify-between">
              <h2 id="keys-title" className="m-0 text-[16px] font-semibold">Keyboard shortcuts</h2>
              <IconButton icon="close" label="Close" onClick={() => setOpen(false)} />
            </div>
            <div className="mt-3 grid gap-x-8 sm:grid-cols-2">
              {SHORTCUTS.map(([k, d]) => (
                <div key={d} className="flex items-center justify-between gap-4 border-b border-white/[0.06] py-2">
                  <span className="text-[14px] text-dim">{d}</span>
                  <span className="flex flex-none gap-1">{k.split(' ').map((x) => <kbd key={x} className="kbd">{x}</kbd>)}</span>
                </div>
              ))}
            </div>
            <p className="mb-0 mt-3 text-[13px] text-faint">On a Mac, use ⌘ in place of Ctrl.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
