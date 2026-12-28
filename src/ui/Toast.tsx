// Toasts (sonner, what shadcn/ui uses), coming up from the bottom centre: the game's news (ui/hud.ts), short
// confirmations ("Name saved"), the welcome after signing in and the consent question (ui/Consent.tsx, bottom left).
// Each has a little picture of the game's own pieces (ui/ToastArt.tsx). `<Toaster />` sits once in the game layout.
import type { CSSProperties } from 'react';
import { Toaster as Sonner, toast as show } from 'sonner';
import { ToastArt, type Art } from './ToastArt';

/** A short confirmation. */
export function toast(text: string, art: Art = 'done'): void {
  show(text, { duration: 2600, icon: <ToastArt art={art} /> });
}

/** Something didn't work: what, and what to do about it. */
export function oops(text: string): void {
  show(text, { duration: 4000, icon: <ToastArt art="oops" /> });
}

/** After signing in: a card with the whole family on it. */
export function welcomeCard(title: string, description: string): void {
  show(title, { description, duration: 5000, className: 'big', icon: <ToastArt art="welcome" /> });
}

/** The sim's news comes as words only (its events are part of the rules): which picture goes with them. */
function artOf(title: string, sub = ''): Art {
  if (title.startsWith('You passed ')) return 'ahead';
  if (title.endsWith(' passed you')) return 'behind';
  if (/^Wave \d+ cleared$/.test(title)) return 'cleared';
  if (/^Wave \d+$/.test(title)) return sub.includes('boss wave') ? 'boss' : 'wave';
  const others: Record<string, Art> = {
    'Boss down': 'bossDown', 'Diggers!': 'digger', 'Shortcut open': 'tunnel', 'Tower down': 'broken', 'Gate torn down': 'gate', 'Helicopter down': 'heli',
  };
  return others[title] ?? 'done';
}

/** Something happened in the game: a wave started or was cleared, a tower went down… */
export function news(title: string, description?: string): void {
  show(title, { description, duration: 3000, icon: <ToastArt art={artOf(title, description)} /> });
}

// above the hint line at the bottom, and an iPhone's home bar
const OFFSET = { bottom: 'calc(max(20px, env(safe-area-inset-bottom)) + 28px)' };

export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      theme="light"
      offset={OFFSET}
      mobileOffset={OFFSET}
      style={
        {
          '--normal-bg': 'var(--card)',
          '--normal-text': 'var(--ink)',
          '--normal-border': 'transparent',
          '--border-radius': '20px',
          fontFamily: 'inherit',
        } as CSSProperties
      }
    />
  );
}
