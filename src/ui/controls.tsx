import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

const ICONS: Record<string, string> = {
  play: 'M7 4.5v15l12-7.5z',
  pause: 'M7 4h3.5v16H7zM13.5 4H17v16h-3.5z',
  restart: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5',
  loop: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  volume: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  mute: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  full: 'M3 8V3h5M21 8V3h-5M3 16v5h5M21 16v5h-5',
  close: 'M6 6l12 12M18 6L6 18',
  undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  reset: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  chevron: 'M6 9l6 6 6-6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10',
  menu: 'M4 7h16M4 12h16M4 17h16',
  step: 'M6 5v14M10 5l9 7-9 7z',
  stepback: 'M18 5v14M14 5l-9 7 9 7z',
  check: 'M5 12l5 5 9-10',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9.5h.01',
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4',
  sparkle: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6',
  split: 'M12 3v18M8 7l-4 5 4 5M16 7l4 5-4 5',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
};

export function Icon({ name, size = 18, className = '' }: { name: keyof typeof ICONS | string; size?: number; className?: string }) {
  const filled = name === 'play' || name === 'pause';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}
      fill={filled ? 'currentColor' : 'none'} stroke={filled ? 'none' : 'currentColor'} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONS[name] ?? ''} />
    </svg>
  );
}

export function IconButton({ icon, label, onClick, active, disabled, size = 18, className = '', kbd }: {
  icon: string; label: string; onClick?: () => void; active?: boolean; disabled?: boolean; size?: number; className?: string; kbd?: string;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={active}
      title={kbd ? `${label}  (${kbd})` : label}
      className={`inline-flex h-10 min-w-10 items-center justify-center rounded-lg px-2 text-dim transition-colors duration-150 hover:bg-white/[0.06] hover:text-ink disabled:pointer-events-none disabled:opacity-35 ${active ? 'bg-white/[0.08] text-ink' : ''} ${className}`}>
      <Icon name={icon} size={size} />
    </button>
  );
}

export function Button({ children, onClick, variant = 'ghost', icon, disabled, className = '', type = 'button', title }: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'outline' | 'danger'; icon?: string; disabled?: boolean; className?: string; type?: 'button' | 'submit'; title?: string;
}) {
  const v = {
    primary: 'bg-white text-black hover:bg-white/90 shadow-[0_0_24px_-6px_rgba(255,255,255,0.55)]',
    ghost: 'text-ink hover:bg-white/[0.07]',
    outline: 'text-ink hairline hover:bg-white/[0.05] hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]',
    danger: 'text-[#ff8f8f] hairline hover:bg-[#ff5c5c]/10',
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={title}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3.5 text-[14px] font-medium transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 ${v} ${className}`}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  );
}

export function Slider({ id, label, value, min, max, step, onChange, format, defaultValue, hint }: {
  id: string; label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; format?: (v: number) => string; defaultValue?: number; hint?: string;
}) {
  const [drag, setDrag] = useState(false);
  const pct = ((value - min) / (max - min)) * 100;
  const shown = format ? format(value) : String(value);
  return (
    <div className="group py-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] text-dim transition-colors group-hover:text-ink" title={hint}>{label}</label>
        <button type="button" className="font-mono text-[13px] text-ink/90 tabular-nums hover:text-white"
          title={defaultValue !== undefined ? 'Reset to default' : undefined}
          onClick={() => defaultValue !== undefined && onChange(defaultValue)}>{shown}</button>
      </div>
      <div className="relative">
        <input id={id} type="range" className="rng" min={min} max={max} step={step} value={value}
          style={{ ['--p' as string]: `${pct}%` }}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          onPointerDown={() => setDrag(true)} onPointerUp={() => setDrag(false)} onBlur={() => setDrag(false)}
          onDoubleClick={() => defaultValue !== undefined && onChange(defaultValue)} />
        <AnimatePresence>
          {drag && (
            <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.12 }}
              className="pointer-events-none absolute -top-7 rounded-md bg-white px-1.5 py-0.5 font-mono text-[12px] text-black"
              style={{ left: `calc(${pct}% + ${7 - pct * 0.14}px)`, transform: 'translateX(-50%)' }}>
              {shown}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function Toggle({ id, label, checked, onChange, hint }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label htmlFor={id} className="group flex min-h-10 cursor-pointer items-center justify-between gap-3 py-1" title={hint}>
      <span className="text-[13px] text-dim transition-colors group-hover:text-ink">{label}</span>
      <span className="relative inline-flex">
        <input id={id} type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-[22px] w-[38px] rounded-full bg-white/[0.1] transition-colors duration-200 peer-checked:bg-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white" />
        <span className="absolute left-[3px] top-[3px] h-4 w-4 rounded-full bg-[#8a8a90] transition-all duration-200 peer-checked:translate-x-4 peer-checked:bg-black" />
      </span>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, size = 'md' }: {
  value: T; options: { id: T; label: string; icon?: string; kbd?: string }[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md';
}) {
  const gid = useId();
  return (
    <div role="radiogroup" aria-label={label} className="relative flex rounded-lg bg-white/[0.04] p-[3px] hairline">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)}
            title={o.kbd ? `${o.label}  (${o.kbd})` : o.label}
            className={`relative z-0 inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 font-medium transition-colors ${size === 'sm' ? 'h-8 text-[12.5px]' : 'h-9 text-[13px]'} ${on ? 'text-black' : 'text-dim hover:text-ink'}`}>
            {on && <motion.span layoutId={gid} className="absolute inset-0 -z-10 rounded-md bg-white shadow-[0_0_18px_-4px_rgba(255,255,255,0.5)]" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            {o.icon && <Icon name={o.icon} size={15} />}
            <span>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string; sample?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)}
            className={`group flex min-h-11 flex-col items-start justify-center rounded-lg px-2.5 py-1.5 text-left transition-all duration-150 ${on ? 'bg-white/[0.09] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35),0_0_18px_-8px_rgba(255,255,255,0.5)]' : 'hairline hover:bg-white/[0.04]'}`}>
            <span className={`text-[12.5px] font-medium ${on ? 'text-white' : 'text-dim group-hover:text-ink'}`}>{o.label}</span>
            {o.sample !== undefined && <span className="w-full truncate font-mono text-[12px] leading-tight text-faint">{o.sample}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function ColorField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <div className="flex min-h-10 items-center justify-between gap-3 py-1">
      <label htmlFor={id} className="text-[13px] text-dim">{label}</label>
      <div className="flex items-center gap-2">
        <input aria-label={`${label} hex`} className="h-8 w-[84px] rounded-md bg-white/[0.04] px-2 font-mono text-[13px] uppercase text-ink hairline outline-none focus:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.4)]"
          value={text ?? value} onChange={(e) => setText(e.target.value)}
          onBlur={() => { if (text && /^#?[0-9a-f]{6}$/i.test(text.trim())) onChange('#' + text.trim().replace('#', '').toLowerCase()); setText(null); }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        <input id={id} type="color" className="sw" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  );
}

export function SelectField<T extends string>({ id, label, value, options, onChange }: { id: string; label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-3 py-1">
      <label htmlFor={id} className="text-[13px] text-dim">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}
        className="sel h-9 rounded-md px-2.5 text-[13px] text-ink hairline outline-none focus-visible:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.5)]">
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function Section({ title, children, defaultOpen = true, aside }: { title: string; children: ReactNode; defaultOpen?: boolean; aside?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-line last:border-b-0">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          className="flex h-12 flex-1 items-center gap-2 px-4 text-left text-[13.5px] font-semibold text-ink">
          <motion.span animate={{ rotate: open ? 0 : -90 }} transition={{ duration: 0.18 }} className="text-faint"><Icon name="chevron" size={15} /></motion.span>
          {title}
        </button>
        {aside && <div className="pr-3">{aside}</div>}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }} className="overflow-hidden">
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

const SPIN = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
export function Spinner({ label }: { label?: string }) {
  const [i, setI] = useState(0);
  useInterval(() => setI((x) => (x + 1) % SPIN.length), 80);
  return <span className="font-mono text-ink" role="status">{SPIN[i]}{label && <span className="ml-2 text-dim">{label}</span>}</span>;
}

export function useInterval(fn: () => void, ms: number | null) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (ms === null) return;
    const t = setInterval(() => ref.current(), ms);
    return () => clearInterval(t);
  }, [ms]);
}
