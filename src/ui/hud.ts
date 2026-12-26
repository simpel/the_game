// What the HUD does on sim events that isn't a re-render: news toasts, the hurt and lives badges, zooming out as the
// map grows, a buzz when the house loses health (its health is a HUD dial). The HUD itself is React (game/Hud.tsx), redrawn on 'changed'.
import { emit, on } from '../core/events';
import { S } from '../core/state';
import { device, type Haptic } from '../platform/device';
import { store } from '../core/storage';
import * as motion from './motion';
import { news } from './Toast';
import { fitCamera, toScreen } from '../render/camera';
import { view } from './view';

/** Which HUD drop menu is open (time, settings or a challenge's board); one at a time. */
export const menus = { open: null as null | 'time' | 'cog' | 'place' };
export function closeMenus(): void {
  if (!menus.open) return;
  menus.open = null;
  emit('changed');
}
export function toggleMenu(which: 'time' | 'cog' | 'place'): void {
  menus.open = menus.open === which ? null : which;
  emit('changed');
}

// game moments felt in the hand (platform/device.ts), unless turned off in the cog menu
let haptics = store.getItem('haptics') !== '0';
export const hapticsOn = (): boolean => haptics;
export function toggleHaptics(): void {
  haptics = !haptics;
  store.setItem('haptics', haptics ? '1' : '0');
  feel('placed'); // on: this is what it feels like
  emit('changed');
}
const feel = (kind: Haptic): void => {
  if (haptics) device.haptic(kind);
};

export function bindHudEvents(): void {
  on('banner', news);
  for (const kind of ['placed', 'unlocked', 'upgradeDone', 'gameOver'] as const) on(kind, () => feel(kind));
  // the map grew: zoom out to show all of it, unless the player is busy building
  on('roadGrew', () => {
    if (!view.edit) fitCamera();
  });
  // the house's red hit cues only when it loses health, not when its wall takes the hit
  let seen: { game: unknown; lives: number } = { game: null, lives: Infinity };
  const lostLives = (): boolean => {
    const lost = seen.game === S ? S.lives < seen.lives : S.lives < S.maxLives;
    seen = { game: S, lives: S.lives };
    return lost;
  };
  on('hurt', (x, y, r, amount, who) => {
    if (who === S.depot) {
      if (!lostLives()) return;
      feel('hurt'); // its health shows on the HUD's dial (game/Hud), no badge
      return;
    }
    const p = toScreen(x, y + r); // bottom edge of what was hit
    motion.hurt(who, p.x, p.y, amount);
  });
}
