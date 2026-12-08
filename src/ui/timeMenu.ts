// The time button: a pie grows through the break like a clock, its centre
// shows the wave number (dark while paused), and a badge shows the early-send coins. Tapping it drops a column of
// Pause · Play · Fast · Next wave. Next wave carries the coins for sending it early.
import { FIRST_BREAK, WAVE_BREAK } from '../config/tuning';
import { emit } from '../core/events';
import { S } from '../core/state';
import { nextWave } from '../sim/log';
import { enemiesLeft, sendPremium } from '../sim/waves';
import { $ } from './dom';
import { FAST_ICON, NEXT_ICON, PAUSE_ICON, PLAY_ICON } from './icons';
import { setCount } from './counter';
import * as motion from './motion';
import { bindDropMenu, closeMenu, isMenuOpen } from './dropMenu';

type Mode = 'pause' | 'play' | 'fast';
const ICONS: Record<Mode | 'next', string> = { pause: PAUSE_ICON, play: PLAY_ICON, fast: FAST_ICON, next: NEXT_ICON };
const LABELS: Record<Mode | 'next', string> = { pause: 'Pause', play: 'Play', fast: 'Fast', next: 'Next wave' };

const mode = (): Mode => (S.paused ? 'pause' : S.speed > 1 ? 'fast' : 'play');

export function setMode(m: Mode): void {
  if (S.phase !== 'play') return;
  S.paused = m === 'pause';
  if (m !== 'pause') S.speed = m === 'fast' ? 2 : 1;
  emit('changed');
}

export const togglePause = (): void => setMode(S.paused ? (S.speed > 1 ? 'fast' : 'play') : 'pause');
export const toggleFast = (): void => setMode(mode() === 'fast' ? 'play' : 'fast');

const menu = (): HTMLElement => $('timeMenu');

const badge = (n: number): string => (n > 0 ? `<em class="price">+${n}</em>` : '');

/** The button and (when open) the menu, refreshed with the HUD. */
export function renderTime(): void {
  const btn = $('timeBtn');
  const bonus = sendPremium();
  // the wave number: during a break, the one the pie is counting down to
  const wave = S.waveState === 'break' && S.phase === 'play' ? S.wave + 1 : S.wave;
  motion.count($('timeIcon'), wave, 'wave');
  const tag = $('timeBadge');
  tag.hidden = !bonus;
  if (bonus) setCount(tag, bonus, '+');
  btn.classList.toggle('on', S.paused);
  btn.setAttribute('aria-label', `Wave ${wave}, ${LABELS[mode()].toLowerCase()}${bonus ? ` (send the next wave now for +${bonus} coins if you hold)` : ''}`);
  if (!isMenuOpen('timeMenu')) return;
  for (const b of menu().querySelectorAll<HTMLButtonElement>('button')) {
    const t = b.dataset.t as Mode | 'next';
    const html = ICONS[t] + (t === 'next' ? badge(bonus) : '') + `<span class="tag">${LABELS[t]}</span>`;
    if (b.innerHTML !== html) b.innerHTML = html;
    b.classList.toggle('on', t === mode());
    b.disabled = S.phase !== 'play';
  }
}

/** Per frame: a pie grows through the break like a clock hand sweeping, full when the next wave comes. */
export function tickClock(): void {
  // in a break it grows like a clock toward the next wave; during a wave it shows what is left of the wave(s)
  // running, shrinking as enemies fall (sent-early waves add to it)
  let fill = 0;
  if (S.phase === 'play' && S.waveState === 'break') {
    const total = S.wave === 0 ? FIRST_BREAK : WAVE_BREAK;
    fill = total > 0 ? 1 - Math.min(1, Math.max(0, S.breakLeft) / total) : 1; // no break: new road drawing out
  } else if (S.phase === 'play') fill = S.wavePeak > 0 ? Math.min(1, enemiesLeft() / S.wavePeak) : 0;
  $('clockFill').style.strokeDasharray = `${fill * 100} 100`;
}

export function bindTimeMenu(): void {
  bindDropMenu('timeBtn', 'timeMenu', renderTime);
  for (const b of menu().querySelectorAll<HTMLButtonElement>('button'))
    b.onclick = () => {
      const t = b.dataset.t as Mode | 'next';
      if (t === 'next') nextWave();
      else setMode(t);
      closeMenu('timeMenu');
    };
}
