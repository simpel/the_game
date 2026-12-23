// Toasts (sonner, what shadcn/ui uses), coming up from the bottom centre in the game's colours: the game's news
// (ui/hud.ts), short confirmations ("Name saved") and the consent question (ui/Consent.tsx, bottom left).
// `<Toaster />` sits once in the game layout.
import type { CSSProperties } from 'react';
import { Toaster as Sonner, toast as show } from 'sonner';

/** A short confirmation. */
export function toast(text: string): void {
  show.success(text, { duration: 2200 });
}

/** Something happened in the game: a wave started or was cleared, a tower went down… */
export function news(title: string, description?: string): void {
  show(title, { description, duration: 3000 });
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
          '--normal-border': 'var(--edge)',
          '--border-radius': '14px',
          fontFamily: 'inherit',
        } as CSSProperties
      }
    />
  );
}
