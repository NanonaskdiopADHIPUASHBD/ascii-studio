// Saves generated files. Inside Claude the page asks the platform's `downloads` capability
// (the viewer confirms each file); elsewhere it falls back to an ordinary browser download.

interface Downloads { save(r: { filename: string; data: Blob | string }): Promise<{ status: string }> }
type ClaudeHost = { use?: (n: string) => Promise<unknown> };

let pending: Promise<Downloads | null> | null = null;

function host(): ClaudeHost | undefined {
  return (window as unknown as { claude?: ClaudeHost }).claude;
}

export function inClaude() {
  return !!host()?.use || window.parent !== window;
}

export function prepareDownloads() {
  const h = host();
  if (!h?.use) return null;
  pending ??= (h.use('downloads') as Promise<Downloads | null>).catch(() => null);
  return pending;
}

export type SaveOutcome = 'saved' | 'declined' | 'unavailable' | 'failed';

export async function saveFile(filename: string, data: Blob | string, mime: string): Promise<{ outcome: SaveOutcome; message?: string }> {
  const p = prepareDownloads();
  if (p) {
    const dl = await p;
    if (dl) {
      try {
        await dl.save({ filename, data });
        return { outcome: 'saved' };
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === 'declined') return { outcome: 'declined', message: 'Save cancelled.' };
        if (code === 'rate_limited') return { outcome: 'failed', message: 'Another save is waiting for confirmation. Try again in a moment.' };
        if (code === 'too_large') return { outcome: 'failed', message: 'This file is too large to save here. Try a smaller resolution.' };
        if (code === 'host_unavailable') return { outcome: 'unavailable', message: 'This app can’t save files. Open the page in a browser or on a computer to save it.' };
        return { outcome: 'unavailable', message: (e as Error).message || 'Saving files isn’t available in this view.' };
      }
    }
    if (window.parent !== window) return { outcome: 'unavailable', message: 'Saving files isn’t available in this view. Open the page in claude.ai to download, or use Copy.' };
  }
  try {
    const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return { outcome: 'saved' };
  } catch (e) {
    return { outcome: 'failed', message: (e as Error).message };
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
