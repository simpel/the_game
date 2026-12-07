import { ENTRY_HIDDEN } from '../config/tuning';
import { S, roadLength } from '../core/state';
import type { Enemy, EnemyType } from '../core/types';
import { ENEMIES } from './index';
import { placeOnPath } from './movement';

/** Difficulty: each cleared wave makes enemies a step stronger. */
export const difficulty = (): number => 1 + S.tier * 0.7;
export function baseHp(): number {
  const w = difficulty();
  return 1.4 + w * 0.6 + w * w * 0.08;
}

export function spawnEnemy(type: EnemyType, hp: number, dist: number, age = 0): Enemy {
  const def = ENEMIES[type];
  const lv = difficulty();
  const e: Enemy = {
    type, hp, maxHp: hp, dist, tunnel: null, tunnelPos: 0, remaining: dist,
    speed: def.speed * (1 + lv * 0.015), slow: 0, x: 0, y: 0, angle: 0, age, flash: 0,
    armor: def.armor ? def.armor * (0.5 + lv * 0.06) : 0, regen: 0, digging: false, gone: false, popped: false,
    tunnelChoice: new Map(),
  };
  S.enemies.push(e);
  placeOnPath(e, 0, true);
  return e;
}

/** Spawns `type` at the road's entry (the wave banner already announced newcomers). */
export function spawnAtEntry(type: EnemyType): Enemy {
  const def = ENEMIES[type];
  S.seen.add(type);
  return spawnEnemy(type, baseHp() * def.hp, roadLength() + ENTRY_HIDDEN);
}

/** Types that join the mix once `tier` waves are cleared. */
export function newcomers(tier: number): EnemyType[] {
  return Object.values(ENEMIES)
    .filter((def) => def.intro?.tier === tier && tier > 0 && (def.available?.() ?? true))
    .map((def) => def.type);
}

function pickType(): EnemyType {
  const pool: [EnemyType, number][] = [];
  for (const def of Object.values(ENEMIES))
    if (def.intro && S.tier >= def.intro.tier && (def.available?.() ?? true)) pool.push([def.type, def.intro.weight]);
  let r = Math.random() * pool.reduce((a, p) => a + p[1], 0);
  for (const [type, w] of pool) if ((r -= w) < 0) return type;
  return 'grunt';
}

/** Spawns the wave's next enemy (queued ones first); returns the gap until the one after. */
export function spawnNext(): number {
  if (S.queue.length) {
    spawnAtEntry(S.queue.shift()!);
    return 0.35;
  }
  const type = pickType();
  S.toSpawn--;
  ENEMIES[type].onSpawn?.();
  spawnAtEntry(type);
  return ENEMIES[type].gap * Math.max(0.45, 1 - S.tier * 0.04) * (0.7 + Math.random() * 0.6);
}
