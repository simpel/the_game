// A short confirmation at the top of the screen ("Name saved"), that drops in and fades away on its own.
// `toast(text)` from anywhere in the browser; <Toaster /> sits once in the game layout.
import gsap from 'gsap';
import { useEffect, useRef, useState } from 'react';

const SHOWN_MS = 2200;
let push: ((text: string) => void) | null = null;

/** Shows `text` for a moment (a newer one replaces it). */
export function toast(text: string): void {
  push?.(text);
}

export function Toaster() {
  const [item, setItem] = useState<{ text: string; id: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    push = (text) => setItem({ text, id: ++id });
    return () => void (push = null);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!item || !el) return;
    gsap.killTweensOf(el);
    const tl = gsap
      .timeline({ onComplete: () => setItem(null) })
      .fromTo(el, { autoAlpha: 0, y: -16, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.32, ease: 'back.out(1.8)' })
      .to(el, { autoAlpha: 0, y: -10, duration: 0.3, ease: 'power1.in' }, `+=${SHOWN_MS / 1000}`);
    return () => void tl.kill();
  }, [item]);
  if (!item) return null;
  return (
    <div className="toast" role="status" ref={ref}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m3.5 8.5 3 3 6-7" />
      </svg>
      {item.text}
    </div>
  );
}
