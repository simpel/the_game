import { emit } from '../core/events';
import { ENTRY_HIDDEN } from '../config/tuning';
import { S, roadLength } from '../core/state';
import type { Enemy, EnemyType } from '../core/types';
import { ENEMIES } from './index';
import { placeOnPath } from './movement';

/** Difficulty: each goal reached makes enemies a step stronger; time barely counts. */
export const difficulty = (): number => 1 + S.tier * 0.85 + S.time / 400;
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

/** Spawns `type` at the road's entry, announcing it the first time. */
export function spawnAtEntry(type: EnemyType): Enemy {
  const def = ENEMIES[type];
  if (type === 'boss') emit('banner', 'Boss', 'every 10th upgrade brings one');
  else if (!S.seen.has(type)) {
    S.seen.add(type);
    if (def.name) emit('banner', 'New', def.name);
  }
  return spawnEnemy(type, baseHp() * def.hp, roadLength() + ENTRY_HIDDEN);
}

function pickType(): EnemyType {
  const pool: [EnemyType, number][] = [];
  for (const def of Object.values(ENEMIES))
    if (def.intro && S.tier >= def.intro.tier && (def.available?.() ?? true)) pool.push([def.type, def.intro.weight]);
  let r = Math.random() * pool.reduce((a, p) => a + p[1], 0);
  for (const [type, w] of pool) if ((r -= w) < 0) return type;
  return 'grunt';
}

/** Continuous spawning from the road's end, once the road has finished animating out. */
export function tickSpawning(dt: number): void {
  if (S.time < 3) return; // a short breather, then it starts by itself
  if (S.drawnLength < roadLength() - 1e-3) return;
  S.spawnTimer -= dt;
  if (S.spawnTimer > 0) return;
  let type: EnemyType;
  let gap: number;
  if (S.queue.length) {
    type = S.queue.shift()!;
    gap = 0.2;
  } else {
    type = pickType();
    ENEMIES[type].onSpawn?.();
    gap = ENEMIES[type].gap * Math.max(0.45, 1 - S.tier * 0.04) * (0.7 + Math.random() * 0.6);
  }
  spawnAtEntry(type);
  S.spawnTimer = gap;
}
