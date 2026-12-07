// Dev menu: spawn any enemy, coins, waves. The D key opens it, for profiles with role 'dev' and on localhost.
// A run that used it is not posted to the leaderboard.
import { emit } from '../core/events';
import { S } from '../core/state';
import type { EnemyType } from '../core/types';
import { ENEMIES } from '../enemies';
import { spawnAtEntry } from '../enemies/spawn';
import { startWave } from '../sim/waves';
import { $ } from './dom';

let allowedByProfile = false;
export const setDevRole = (isDev: boolean): void => void (allowedByProfile = isDev);
export const devAllowed = (): boolean => allowedByProfile || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

function act(fn: () => void): void {
  if (S.phase !== 'play') return;
  S.devUsed = true;
  fn();
  emit('changed');
}

function spawn(type: EnemyType): void {
  act(() => {
    if (type === 'swarm') S.queue.push('swarm', 'swarm', 'swarm');
    spawnAtEntry(type);
  });
}

function render(): void {
  const bar = $('devBar');
  bar.innerHTML = '<span class="lbl">spawn</span>';
  for (const def of Object.values(ENEMIES)) {
    if (def.type === 'mini') continue;
    const b = document.createElement('button');
    b.innerHTML = `<i style="background:${def.color}"></i>${def.type}`;
    b.onclick = () => spawn(def.type);
    bar.appendChild(b);
  }
  bar.insertAdjacentHTML('beforeend', '<span class="lbl">game</span>');
  const button = (label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => act(fn);
    bar.appendChild(b);
  };
  button('+10 coins', () => (S.coins += 10));
  button('win wave', () => {
    if (S.waveState === 'break') startWave();
    S.plan = [];
    S.queue = [];
    S.enemies.forEach((e) => (e.hp = 0));
  });
  button('+5 lives', () => {
    S.lives += 5;
    S.maxLives = Math.max(S.maxLives, S.lives);
  });
  button('clear', () => S.enemies.forEach((e) => (e.hp = 0)));
}

export function toggleDev(): void {
  const on = $('devBar').hidden;
  if (on && !devAllowed()) return;
  if (on) render();
  $('devBar').hidden = !on;
  document.body.classList.toggle('dev', on);
}

/** Closes the menu if dev access was lost (signed out of a dev profile). */
export function refreshDev(): void {
  if (!devAllowed() && !$('devBar').hidden) toggleDev();
}
