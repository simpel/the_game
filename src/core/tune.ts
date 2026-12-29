// The live tuning: a few multipliers the tuner (src/server/tuner.ts) moves from how verified runs went, one
// global set for everyone. Each set is a row in `tunes` (id = version); a run keeps the id it was played under
// and the verifier replays it with that row, so replays stay exact. Rules code reads them from `S.tune`.

import { toBalance, type Balance } from './balance';

export interface Tune {
  /** The `tunes` row this set came from. */
  id: number;
  /** × coins a cleared wave pays. */
  coins: number;
  /** × enemy health. */
  hp: number;
  /** × the lives an enemy takes off the house when it gets there. */
  hit: number;
  /** × a missile's damage, and × what each Missiles level adds to it: lower means weaker missiles and flatter upgrades. */
  guard: number;
  /** Towers', enemies' and upgrades' numbers that differ from the defaults (core/balance.ts). */
  balance?: Balance;
}

/** The first row (`tunes` id 1): used offline until a fresher set has been fetched once. */
export const DEFAULT_TUNE: Tune = { id: 1, coins: 1, hp: 1, hit: 1, guard: 1 };

/** Bounds the tuner keeps every knob inside. */
export const TUNE_MIN = 0.5;
export const TUNE_MAX = 2;

const knob = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= TUNE_MIN && v <= TUNE_MAX ? v : null);

/** A row from the server or storage as a `Tune`, or null if any field is off. */
export function toTune(row: unknown): Tune | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const coins = knob(Number(r.coins));
  const hp = knob(Number(r.hp));
  const hit = knob(Number(r.hit));
  const guard = r.guard == null ? 1 : knob(Number(r.guard)); // sets cached before this knob existed
  const balance = toBalance(r.balance);
  if (!Number.isInteger(r.id) || (r.id as number) < 1 || coins == null || hp == null || hit == null || guard == null || !balance) return null;
  return { id: r.id as number, coins, hp, hit, guard, balance };
}
