import type { Enemy, EnemyType } from '../core/types';

/** Everything that makes one enemy type: numbers, looks, and optional behaviour hooks. */
export interface EnemyDef {
  type: EnemyType;
  color: string;
  hp: number; // × the current wave's base hp
  speed: number; // cells per second
  gap: number; // seconds before the next spawn
  damage: number; // lives taken at the depot
  size: number;
  armor?: number; // flat damage reduction (scaled by level)
  /** Shown in the "New" banner the first time it appears. */
  name?: string;
  /** Tier (goals reached) from which it spawns on its own, and how often (grunt = 4). */
  intro?: { tier: number; weight: number };
  /** Extra condition for spawning (e.g. diggers need a long road). */
  available?(): boolean;

  /** Body outline around (0,0), facing +x, ~0.4 cells long. */
  shape(ctx: CanvasRenderingContext2D): void;
  /** Extra drawing in body space (after the body). */
  decorate?(ctx: CanvasRenderingContext2D, e: Enemy): void;
  /** Extra drawing in world space (after the body). */
  drawOver?(ctx: CanvasRenderingContext2D, e: Enemy): void;
  /** Extra body rotation (radians). */
  spin?(e: Enemy): number;

  /** Spawned on its own: queue followers etc. */
  onSpawn?(): void;
  /** How many more of its kind `onSpawn` queues (counted in its wave's health, sim/purse.ts). */
  followers?: number;
  /** Each frame, before moving. */
  beforeMove?(e: Enemy, dt: number): void;
  /** Each frame, after moving. */
  afterMove?(e: Enemy, dt: number): void;
  /** Adjust incoming damage. */
  takeDamage?(e: Enemy, damage: number): number;
  /** Killed (not on reaching the depot). */
  onDeath?(e: Enemy): void;
}
