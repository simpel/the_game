// Back, in the apps (Android's system back, iOS's swipe from the edge): one step at a time. Whatever lies on top goes
// first (a dialog, an open menu), then the game's own steps (app/game.ts), then the screen before, then the app.
import { useEffect, useRef } from 'react';
import { bridge, ui } from '../app/bridge';
import { device } from '../platform/device';

const layers: (() => void)[] = [];

/** Nothing open that back would close. */
export const allClosed = (): boolean => !layers.length;

/** While `active`, back does `fn` (closing what the caller shows) instead of leaving the screen. */
export function useBack(active: boolean, fn: () => void): void {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    if (!active) return;
    const layer = (): void => latest.current();
    layers.push(layer);
    return () => void layers.splice(layers.indexOf(layer), 1);
  }, [active]);
}

/** The screens walked through since the menu; the menu and the game start it over. */
let trail: string[] = [];
export function walked(path: string): void {
  if (path === '/' || path === '/play') trail = [];
  else if (trail.includes(path)) trail.length = trail.indexOf(path) + 1;
  else trail.push(path);
}

export function goBack(navigate: (path: string) => void): void {
  const top = layers.at(-1);
  if (top) return top();
  if (ui.path === '/play' && bridge.back?.()) return;
  if (ui.path === '/') return device.app?.leave();
  navigate(trail.at(-2) ?? '/');
}
