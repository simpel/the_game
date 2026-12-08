// Everything on screen that isn't the canvas, refreshed on the simulation's 'changed' event.
import { on } from '../core/events';
import { S } from '../core/state';
import { refreshDev } from './devMenu';
import { $ } from './dom';
import { renderTime, tickClock } from './timeMenu';
import * as motion from './motion';
import { healPicked, removePicked, renderPopover, sonicPicked } from './popover';
import { fitCamera, toScreen } from '../render/camera';
import { house } from '../render/house';
import { renderTray } from './tray';
import { view } from './view';

export function refreshHud(): void {
  const coinBtn = $('coinBtn');
  motion.count($('coinN'), S.coins, 'coin');
  coinBtn.setAttribute('aria-label', `${S.coins} coins`);

  if (view.pick) renderPopover();
  renderTray();

  renderTime();
  refreshDev();

  const hint = $('hint');
  const text =
    S.paused ? 'paused · build freely'
    : !S.towers.length && S.phase === 'play' ? 'drag a tower onto the map'
    : '';
  if (text) hint.textContent = text;
  hint.style.opacity = text ? 1 : 0;
}

/** Per frame: the time button's pie. */
export function tickHud(): void {
  tickClock();
}

// Banners queue: each gets its moment, so "Waves cleared" isn't cut off by the next wave starting right behind it.
const BANNER_GAP = 1300; // ms a banner has before the next may replace it
let bannerFree = 0;
function showBanner(title: string, sub = ''): void {
  const at = Math.max(performance.now(), bannerFree);
  bannerFree = at + BANNER_GAP;
  setTimeout(() => {
    $('bannerT').textContent = title;
    $('bannerS').textContent = sub;
    motion.banner($('banner'));
  }, at - performance.now());
}

on('changed', refreshHud);
on('banner', showBanner);
// the map grew: zoom out to show all of it, unless the player is busy building
on('roadGrew', () => {
  if (!view.edit && !view.drag) fitCamera();
});
on('depotHit', () => navigator.vibrate?.(30));
on('hurt', (x, y, r, amount, who) => {
  if (who === S.depot) {
    // the house: lives left, always centred above its outline
    const pts = house().ground.outline;
    const xs = pts.map((q) => q.x);
    const p = toScreen((Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...pts.map((q) => q.y)));
    motion.livesLeft(p.x, p.y - 4, S.lives);
    return;
  }
  const p = toScreen(x, y + r); // bottom edge of what was hit
  motion.hurt(who, p.x, p.y, amount);
});
$('pickBtn').onclick = removePicked;
$('healBtn').onclick = healPicked;
$('sonicBtn').onclick = sonicPicked;
