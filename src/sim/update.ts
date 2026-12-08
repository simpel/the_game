// One simulation step. No DOM here: the UI follows through events (core/events.ts).
import { S, roadLength } from '../core/state';
import { clearDead, tickAlarm, tickEnemies } from '../enemies/lifecycle';
import { spawnEnemy } from '../enemies/spawn';
import { abandonIdleDig } from '../enemies/digger/tunnels';
import { tickCombat } from './combat';
import { tickEffects } from './effects';
import { tickShock } from './sonic';
import { tickWaves } from './waves';

/** Things that animate even while the game is frozen (effects fading, build pop-ins). */
export function tickAlways(dt: number): void {
  S.clock += dt;
  tickEffects(dt);
}

export function step(dt: number): void {
  S.time += dt;
  // new road draws out before the next wave can start, so it runs on game time: a part of the game
  const L = roadLength();
  S.drawnLength = Math.min(L, S.drawnLength + dt * Math.max(8, (L - S.drawnLength) * 3));
  S.depotHit = Math.max(0, S.depotHit - dt * 3);
  tickWaves(dt);
  if (S.activeDig?.done) S.activeDig = null;
  abandonIdleDig();
  tickEnemies(dt);
  tickShock(dt);
  if (S.phase === 'play') tickCombat(dt);
  clearDead();
  tickAlarm(dt);
}

export { spawnEnemy };
