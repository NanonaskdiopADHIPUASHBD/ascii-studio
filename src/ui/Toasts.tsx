import { AnimatePresence, motion } from 'framer-motion';
import { useStudio } from '../state/store';
import { Icon } from './controls';

export function Toasts() {
  const toasts = useStudio((s) => s.toasts);
  const dismiss = useStudio((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(380px,calc(100vw-32px))] flex-col gap-2" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`glass pointer-events-auto flex items-start gap-3 rounded-lg p-3 pr-2 text-[14px] shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)] ${t.kind === 'error' ? 'shadow-[inset_0_0_0_1px_rgba(255,110,110,0.45)]' : 'hairline'}`}>
            <span className={`mt-[7px] h-1.5 w-1.5 flex-none rounded-full ${t.kind === 'error' ? 'bg-[#ff6e6e]' : t.kind === 'ok' ? 'bg-white shadow-[0_0_8px_white]' : 'bg-white/50'}`} />
            <span className="flex-1 text-ink">{t.msg}</span>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="grid h-7 w-7 place-items-center rounded text-faint hover:text-ink"><Icon name="close" size={14} /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
