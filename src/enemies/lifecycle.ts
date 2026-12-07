import { PALETTE } from '../config/palette';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Enemy } from '../core/types';
import { ring, shards } from '../sim/effects';
import { onKill } from '../sim/progression';
import { ENEMIES } from './index';
import { advance, placeOnPath } from './movement';

/** Moves every enemy; ones reaching the depot cost lives. */
export function tickEnemies(dt: number): void {
  for (const e of S.enemies) {
    const def = ENEMIES[e.type];
    e.slow -= dt;
    e.age += dt;
    e.flash = Math.max(0, e.flash - dt * 6);
    def.beforeMove?.(e, dt);
    e.digging = false;
    const inOwnTunnel = !!e.tunnel && !e.tunnel.done; // diggers scurry up their own tunnel to the front
    advance(e, e.speed * (e.slow > 0 ? 0.5 : 1) * (inOwnTunnel ? 2 : 1) * dt);
    placeOnPath(e, dt);
    def.afterMove?.(e, dt);
    if (e.remaining <= 1e-6 && e.hp > 0) reachDepot(e);
  }
}

function reachDepot(e: Enemy): void {
  e.hp = 0;
  e.gone = true;
  if (S.phase !== 'play') return;
  S.lives -= ENEMIES[e.type].damage;
  S.depotHit = 1;
  ring(0, 0, 0.3, 1.4, PALETTE.danger, 0.6);
  emit('depotHit');
  emit('changed');
  if (S.lives <= 0) emit('gameOver');
}

/** Death effects and rewards for enemies killed this frame; then drops all dead enemies. */
export function clearDead(): void {
  for (const e of S.enemies) {
    if (e.hp > 0 || e.gone || e.popped) continue;
    e.popped = true;
    const def = ENEMIES[e.type];
    S.effects.push({ kind: 'pop', x: e.x, y: e.y, color: def.color, t: 0, life: 0.35 });
    shards(e.x, e.y, def.color, 6, def.size);
    def.onDeath?.(e);
    emit('kill', e.type);
    if (S.phase === 'play') onKill();
  }
  S.enemies = S.enemies.filter((e) => e.hp > 0);
}
