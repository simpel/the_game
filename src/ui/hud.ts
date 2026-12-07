// Everything on screen that isn't the canvas, refreshed on the simulation's 'changed' event.
import { emit, on } from '../core/events';
import { roadLength, S } from '../core/state';
import { record } from '../core/storage';
import { setMode } from '../input/modes';
import { renderAccountButton } from '../online/account';
import { TOWER_ORDER, TOWERS } from '../towers';
import { refreshDevButton } from './devMenu';
import { $ } from './dom';
import { isMuted, setMuted } from '../audio';
import { PAUSE_ICON, PLAY_ICON, SOUND_OFF_ICON, SOUND_ON_ICON } from './icons';
import * as motion from './motion';
import { removePicked, renderPopover } from './popover';
import { refreshShop } from './shop';
import { renderTray } from './tray';
import { view } from './view';

/** The road counter ticks up one cell per frame to the real length. */
let shownLength = 0;

export function refreshHud(): void {
  const len = roadLength();
  if (shownLength > len) setShownLength(len);
  $('best').textContent = Math.max(record.best, len);
  renderAccountButton();

  const canBuy = TOWER_ORDER.some((t) => S.coins >= TOWERS[t].cost);
  const ready = !!S.offer && S.phase === 'play';
  const coinBtn = $('coinBtn');
  motion.coins(coinBtn, $('coinN'), S.coins, ready);
  motion.plusBadge($('coinPlus'), canBuy);
  coinBtn.classList.toggle('ready', ready);
  coinBtn.setAttribute('aria-label', `${S.coins} coins${ready ? ', upgrade ready' : ''}${canBuy ? ', can buy towers' : ''}`);

  if (view.pick) renderPopover();
  refreshShop();
  renderTray();

  const pause = $('pauseBtn');
  pause.innerHTML = S.paused ? PLAY_ICON : PAUSE_ICON;
  pause.classList.toggle('on', S.paused);
  refreshDevButton();
  renderSoundButton();

  const toggle = $('modeTog');
  motion.toggleShow(toggle, view.edit && S.phase === 'play');
  $('modeBuild').classList.toggle('on', view.mode === 'build');
  $('modeDel').classList.toggle('on', view.mode === 'delete');
  motion.knobTo(toggle.querySelector('.knob'), view.mode === 'delete');

  const hint = $('hint');
  const text =
    view.edit && view.mode === 'delete' ? 'tap a tower to remove it'
    : S.paused ? 'paused · build freely'
    : !S.towers.length && S.phase === 'play' ? 'drag a tower onto the map'
    : '';
  if (text) hint.textContent = text;
  hint.style.opacity = text ? 1 : 0;
}

function renderSoundButton(): void {
  const b = $('soundBtn');
  b.innerHTML = isMuted() ? SOUND_OFF_ICON : SOUND_ON_ICON;
  b.setAttribute('aria-label', isMuted() ? 'Sound off (tap to turn on)' : 'Sound on (tap to mute)');
  b.classList.toggle('on', isMuted());
}

function setShownLength(n: number): void {
  shownLength = n;
  $('len').textContent = n;
}

/** Per frame: count the road length up as new road appears. */
export function tickHud(): void {
  if (shownLength >= roadLength()) return;
  setShownLength(shownLength + 1);
  const el = $('len');
  el.classList.add('bump');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('bump'), 120);
}

export function resetHud(length: number): void {
  setShownLength(length);
}

export function togglePause(): void {
  if (S.phase !== 'play') return;
  S.paused = !S.paused;
  emit('changed');
}

function showBanner(title: string, sub = ''): void {
  $('bannerT').textContent = title;
  $('bannerS').textContent = sub;
  motion.banner($('banner'));
}

on('changed', refreshHud);
on('banner', showBanner);
on('depotHit', () => navigator.vibrate?.(30));
$('pauseBtn').onclick = togglePause;
export function toggleMute(): void {
  setMuted(!isMuted());
  renderSoundButton();
}

$('soundBtn').onclick = toggleMute;
$('modeBuild').onclick = () => setMode('build');
$('modeDel').onclick = () => setMode('delete');
$('pickBtn').onclick = removePicked;
