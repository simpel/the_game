// A set's changes to the numbers (config/numbers.ts has the defaults, core/numbers.ts reads them in a run). A set
// carries only what differs (`Tune.balance`), frozen for the season like the rest of it, and the verifier replays with
// the same row. It is data the apps fetch: numbers only, for things the game already has, each inside its bounds.
import { ENEMY_NUMBERS, RULE_NUMBERS, TOWER_NUMBERS, type EnemyNumbers, type Rule, type TowerNumbers } from '../config/numbers';
import type { EnemyType, TowerType } from './types';

type Changes<T> = Partial<Record<keyof T, number>>;
export interface Balance {
  towers?: Partial<Record<TowerType, Changes<TowerNumbers>>>;
  enemies?: Partial<Record<EnemyType, Changes<EnemyNumbers>>>;
  rules?: Partial<Record<Rule, number>>;
}

/** Every number that can change, as [group, what it belongs to, which, its default]; rules belong to ''. */
export const NUMBERS: { group: keyof Balance; of: string; key: string; base: number }[] = [
  ...Object.entries(TOWER_NUMBERS).flatMap(([of, n]) => Object.entries(n).map(([key, base]) => ({ group: 'towers' as const, of, key, base: base as number }))),
  ...Object.entries(ENEMY_NUMBERS).flatMap(([of, n]) => Object.entries(n).map(([key, base]) => ({ group: 'enemies' as const, of, key, base: base as number }))),
  ...Object.entries(RULE_NUMBERS).map(([key, base]) => ({ group: 'rules' as const, of: '', key, base })),
];

/** Coins and counts: whole numbers. */
const WHOLE = new Set(['cost', 'unlock', 'healCost', 'healthUp', 'wallPerLevel', 'helipadCost', 'heliLaunch', 'heliRebuild', 'heliAmmo']);

export interface Bounds {
  min: number;
  max: number;
  whole: boolean;
}
/** A quarter to four times the default, except where that would break the game. */
export function bounds(n: (typeof NUMBERS)[number]): Bounds {
  const whole = WHOLE.has(n.key);
  if (n.key === 'upgradeGrowth') return { min: 1.1, max: 3, whole };
  if (n.of === 'gun' && n.key === 'cost') return { min: 1, max: 3, whole }; // the first-run tutorial buys a Dot and two upgrades with the start coins
  const round = (v: number, f: typeof Math.ceil): number => (whole ? Math.max(1, f(v)) : Math.round(v * 1e4) / 1e4);
  return { min: round(n.base / 4, Math.ceil), max: round(n.base * 4, Math.floor), whole };
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const find = (b: unknown, n: (typeof NUMBERS)[number]): unknown => {
  const g = isObject(b) ? b[n.group] : undefined;
  const o = n.group === 'rules' ? g : isObject(g) && Object.hasOwn(g, n.of) ? g[n.of] : undefined;
  return isObject(o) && Object.hasOwn(o, n.key) ? o[n.key] : undefined;
};
/** `n` in a set: its change, or the default. */
export const numberIn = (b: Balance | undefined, n: (typeof NUMBERS)[number]): number => (find(b, n) as number | undefined) ?? n.base;

/** A balance with only what differs from the defaults. */
export function balanceOf(value: (n: (typeof NUMBERS)[number]) => number): Balance {
  const out: Record<string, Record<string, unknown>> = {};
  for (const n of NUMBERS) {
    const v = value(n);
    if (v === n.base) continue;
    const g = (out[n.group] ??= {});
    if (n.group === 'rules') g[n.key] = v;
    else (g[n.of] ??= {}) && ((g[n.of] as Record<string, number>)[n.key] = v);
  }
  return out as Balance;
}

/** How many numbers `b` holds, known or not. */
const count = (b: unknown): number => (isObject(b) ? Object.values(b).reduce((a: number, v) => a + count(v), 0) : 1);

/**
 * `raw` (a row's column, storage, a form) as a balance, or null if anything in it isn't a known number inside its bounds.
 * All or nothing: a run on half a set would not replay.
 */
export function toBalance(raw: unknown): Balance | null {
  if (raw == null) return {};
  if (!isObject(raw)) return null;
  let known = 0;
  for (const n of NUMBERS) {
    const v = find(raw, n);
    if (v === undefined) continue;
    const { min, max, whole } = bounds(n);
    if (typeof v !== 'number' || !(v >= min && v <= max) || (whole && !Number.isInteger(v))) return null;
    known++;
  }
  return known === count(raw) ? balanceOf((n) => numberIn(raw as Balance, n)) : null;
}

/** What changed between two sets, in words: "gun damage 1 → 1.2". */
export const changes = (from: Balance | undefined, to: Balance | undefined): string[] =>
  NUMBERS.flatMap((n) => {
    const [a, b] = [numberIn(from, n), numberIn(to, n)];
    return a === b ? [] : [`${n.of ? n.of + ' ' : ''}${n.key} ${a} → ${b}`];
  });
