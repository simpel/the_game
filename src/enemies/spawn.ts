import { ENTRY_HIDDEN } from "../config/balance";
import { enemyNum } from "../core/numbers";
import { S, roadLength } from "../core/state";
import type { Enemy, EnemyType } from "../core/types";
import { ENEMIES } from "./index";
import { placeOnPath } from "./movement";

/** Difficulty: each wave spawns a step stronger than the last (wave n at tier n − 1, even when sent early). */
const difficulty = (tier = S.spawnTier): number => 1 + tier * 0.7;
/** A plain enemy's health at `tier` (the spawning wave's by default), × the live tuning's health knob. */
export function baseHp(tier = S.spawnTier): number {
  const w = difficulty(tier);
  return (1.4 + w * 0.6 + w * w * 0.08) * S.tune.hp;
}

export function spawnEnemy(
  type: EnemyType,
  hp: number,
  dist: number,
  age = 0,
): Enemy {
  const lv = difficulty();
  const e: Enemy = {
    type,
    wave: S.spawnWave,
    hp,
    maxHp: hp,
    dist,
    tunnel: null,
    tunnelPos: 0,
    remaining: dist,
    speed: enemyNum(type, "speed") * (1 + lv * 0.015),
    slow: 0,
    x: 0,
    y: 0,
    angle: 0,
    age,
    flash: 0,
    armor: enemyNum(type, "armor") * (0.5 + lv * 0.06),
    regen: 0,
    digging: false,
    gone: false,
    popped: false,
    tunnelChoice: new Map(),
  };
  S.enemies.push(e);
  placeOnPath(e, 0, true);
  return e;
}

/** Spawns `type` at the road's entry (the wave banner already announced newcomers). */
export function spawnAtEntry(type: EnemyType): Enemy {
  S.seen.add(type);
  return spawnEnemy(
    type,
    baseHp() * enemyNum(type, "hp") * S.waveHp,
    roadLength() + ENTRY_HIDDEN,
  );
}

/** Types that join the mix once `tier` waves are cleared. */
export function newcomers(tier: number): EnemyType[] {
  return Object.values(ENEMIES)
    .filter(
      (def) =>
        def.intro?.tier === tier && tier > 0 && (def.available?.() ?? true),
    )
    .map((def) => def.type);
}

/** Types that can come at `tier`, with their weights. */
export function pool(tier = S.tier): [EnemyType, number][] {
  const out: [EnemyType, number][] = [];
  for (const def of Object.values(ENEMIES))
    if (def.intro && tier >= def.intro.tier && (def.available?.() ?? true))
      out.push([def.type, def.intro.weight]);
  return out;
}

/** A weighted pick from `from`, on the seeded wave stream. */
export function pickType(from = pool()): EnemyType {
  let r = S.rng.waves() * from.reduce((a, p) => a + p[1], 0);
  for (const [type, w] of from) if ((r -= w) < 0) return type;
  return "grunt";
}

/** Spawns the wave's next enemy (queued ones first); returns the gap until the one after. */
export function spawnNext(): number {
  if (S.queue.length) {
    spawnAtEntry(S.queue.shift()!);
    return 0.35;
  }
  const { type, wave, hp } = S.plan.shift()!;
  S.spawnTier = wave - 1; // followers queued by this one (swarms) share its strength and wave
  S.spawnWave = wave;
  S.waveHp = hp;
  ENEMIES[type].onSpawn?.();
  spawnAtEntry(type);
  return (
    ENEMIES[type].gap *
    Math.max(0.45, 1 - S.spawnTier * 0.04) *
    (0.7 + S.rng.waves() * 0.6)
  );
}
