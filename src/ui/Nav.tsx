import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { Route } from '../state/store';
import { useStudio } from '../state/store';
import { pickFile } from '../lib/studio';
import { Icon } from './controls';

const GLYPHS = '#%@*+=-:.01ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOGO = 'ASCII.STUDIO';

/** Wordmark that decodes itself on load and glitches a letter now and then. */
export function Logo() {
  const animate = useStudio((s) => s.settings.animate);
  const [text, setText] = useState(animate ? LOGO.replace(/[^.]/g, ' ') : LOGO);
  useEffect(() => {
    if (!animate) { setText(LOGO); return; }
    let frame = 0;
    const intro = setInterval(() => {
      frame++;
      setText(LOGO.split('').map((c, i) => (c === '.' || i < frame / 2 ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join(''));
      if (frame > LOGO.length * 2) { clearInterval(intro); setText(LOGO); }
    }, 38);
    const glitch = setInterval(() => {
      const i = (Math.random() * LOGO.length) | 0;
      if (LOGO[i] === '.') return;
      setText(LOGO.slice(0, i) + GLYPHS[(Math.random() * 10) | 0] + LOGO.slice(i + 1));
      setTimeout(() => setText(LOGO), 110);
    }, 4200);
    return () => { clearInterval(intro); clearInterval(glitch); };
  }, [animate]);
  return (
    <a href="#" className="group flex items-center gap-2.5 rounded-md" aria-label="ASCII.STUDIO home">
      <span aria-hidden="true" className="grid h-6 w-6 grid-cols-3 grid-rows-3 gap-[2px] rounded-[5px] bg-white/[0.06] p-[4px] hairline">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className="rounded-[1px] bg-white pulse-dot" style={{ animationDelay: `${(i % 3) * 0.18 + Math.floor(i / 3) * 0.24}s` }} />
        ))}
      </span>
      <span className="font-mono text-[14.5px] font-semibold tracking-[0.06em] text-white transition-[text-shadow] duration-300 group-hover:text-glow">{text}</span>
    </a>
  );
}

const LINKS: { route: Route | 'workspace'; label: string; hash: string }[] = [
  { route: 'workspace', label: 'Workspace', hash: '#workspace' },
  { route: 'gallery', label: 'Gallery', hash: '#gallery' },
  { route: 'docs', label: 'Documentation', hash: '#docs' },
  { route: 'prefs', label: 'Settings', hash: '#prefs' },
];

export function Nav() {
  const route = useStudio((s) => s.route);
  const [open, setOpen] = useState(false);
  const active = (r: string) => (r === 'workspace' ? route === 'studio' : route === r);
  return (
    <header className="glass sticky top-0 z-40 border-b border-line">
      <nav className="mx-auto flex h-14 max-w-[1680px] items-center gap-4 px-[max(2vw,16px)]" aria-label="Main">
        <Logo />
        <div className="ml-6 hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <a key={l.hash} href={l.hash}
              className={`relative rounded-md px-3 py-2 text-[14px] transition-colors ${active(l.route) ? 'text-white' : 'text-dim hover:text-ink'}`}>
              {l.label}
              {active(l.route) && <motion.span layoutId="nav-underline" className="absolute inset-x-3 -bottom-[9px] h-px bg-white shadow-[0_0_12px_rgba(255,255,255,0.9)]" />}
            </a>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-1 sm:flex">
            <claude-people></claude-people>
            <claude-comment></claude-comment>
            <claude-share></claude-share>
          </span>
          <button type="button" onClick={() => pickFile((ok) => { if (ok) location.hash = '#workspace'; })}
            className="hidden h-9 items-center gap-2 rounded-lg bg-white px-3.5 text-[13.5px] font-semibold text-black transition-transform hover:scale-[1.02] sm:inline-flex">
            <Icon name="upload" size={15} /> Upload
          </button>
          <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-dim hover:bg-white/5 md:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            <Icon name={open ? 'close' : 'menu'} />
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-line md:hidden">
            <div className="flex flex-col p-2">
              {LINKS.map((l) => (
                <a key={l.hash} href={l.hash} onClick={() => setOpen(false)}
                  className={`rounded-lg px-3 py-3 text-[15px] ${active(l.route) ? 'bg-white/[0.06] text-white' : 'text-dim'}`}>{l.label}</a>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
