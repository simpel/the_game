// Waves: a break (build, upgrade) → a wave of enemies → coins and more road → the next break.
import { BOSS_EVERY, WAVE_BASE, WAVE_BREAK, WAVE_GROWTH } from '../config/tuning';
import { emit } from '../core/events';
import { S, roadLength } from '../core/state';
import { ENEMIES } from '../enemies';
import { newcomers, spawnNext } from '../enemies/spawn';
import { waveCleared } from './progression';

export const waveSize = (n: number): number => WAVE_BASE + WAVE_GROWTH * n;

/** Enemies of the current wave still to beat: unspawned, queued and on the map. */
export const enemiesLeft = (): number => S.toSpawn + S.queue.length + S.enemies.length;

/** Starts the next wave now (the break timer, or the N key). */
export function startWave(): void {
  if (S.phase !== 'play' || S.waveState !== 'break') return;
  S.wave++;
  S.waveState = 'wave';
  S.toSpawn = waveSize(S.wave);
  S.spawnTimer = 0;
  // a newly unlocked type opens the wave, so it shows up for sure
  const fresh = newcomers(S.tier);
  S.queue.push(...fresh);
  const boss = S.wave % BOSS_EVERY === 0;
  if (boss) S.queue.push('boss');
  S.wavePeak = enemiesLeft();
  const names = fresh.map((t) => ENEMIES[t].name).filter(Boolean);
  emit('banner', `Wave ${S.wave}`, boss ? 'boss wave' : names.length ? `new: ${names.join(', ')}` : '');
  emit('waveStart');
  emit('changed');
}

export function tickWaves(dt: number): void {
  if (S.phase !== 'play') return;
  if (S.waveState === 'break') {
    if (S.drawnLength < roadLength() - 1e-3) return; // let new road finish drawing out
    const before = Math.ceil(S.breakLeft);
    S.breakLeft -= dt;
    if (S.breakLeft <= 0) startWave();
    else if (Math.ceil(S.breakLeft) !== before) emit('changed'); // the countdown on the button
    return;
  }
  S.wavePeak = Math.max(S.wavePeak, enemiesLeft()); // swarms add followers as they come
  if (S.toSpawn > 0 || S.queue.length) {
    S.spawnTimer -= dt;
    if (S.spawnTimer <= 0) {
      S.spawnTimer = spawnNext();
      emit('changed');
    }
  } else if (!S.enemies.length) {
    S.waveState = 'break';
    S.breakLeft = WAVE_BREAK;
    waveCleared();
  }
}
