import { S } from '../core/state';
import type { Enemy, Tower } from '../core/types';
import type { TowerStats } from './types';
import { atan2, hypot } from '../core/dmath';

/** The live enemy in range that is closest to the depot. */
export function frontmostInRange(t: Tower, range: number): Enemy | null {
  let best: Enemy | null = null;
  for (const e of S.enemies)
    if (e.hp > 0 && hypot(e.x - t.x, e.y - t.y) < range && (!best || e.remaining < best.remaining)) best = e;
  return best;
}

/** Turret behaviour shared by aimed towers: turn towards the frontmost enemy, fire when the cooldown allows. */
export function aimAndFire(t: Tower, stats: TowerStats, dt: number, fire: (target: Enemy) => void): void {
  const target = frontmostInRange(t, stats.range);
  if (!target) return;
  const want = atan2(target.y - t.y, target.x - t.x);
  const diff = ((want - t.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  t.angle += diff * Math.min(1, dt * 14);
  if (t.cooldown > 0) return;
  t.cooldown = t.cooldownMax = 1 / stats.rate;
  t.kick = 1;
  fire(target);
}
