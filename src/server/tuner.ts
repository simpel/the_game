// The tuner: looks at how verified runs on the live set went and, if they miss the targets, proposes the next
// set (docs/balance-levers.md, step 7). One global set for everyone, small steps, at most one change a day, and
// only once enough runs are in, so it can't chase noise or swing back and forth.
import { TUNE_MAX, TUNE_MIN, type Tune } from '../core/tune';

/** Runs needed on a set before the tuner judges it. */
export const MIN_RUNS = 40;
/** Hours a set stays live at least. */
export const MIN_HOURS = 24;
/** The typical run ends in this band of waves… */
export const MEDIAN_BAND = [12, 15] as const;
/** …and the best tenth gets this far. */
export const TOP_BAND = [25, 35] as const;
/** Largest change to a knob in one step (share). */
export const MAX_STEP = 0.05;

export interface Seen {
  runs: number;
  median: number;
  p90: number;
}

export interface Proposal {
  coins: number;
  hp: number;
  hit: number;
  reason: string;
  seen: Seen;
}

/** The `q` quantile of sorted numbers (linear between neighbours, like Postgres percentile_cont). */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/** How far `v` is below (+) or above (−) a band; 0 inside it. */
const miss = (v: number, [lo, hi]: readonly [number, number]): number => (v < lo ? lo - v : v > hi ? hi - v : 0);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const knob = (v: number): number => clamp(Math.round(v * 100) / 100, TUNE_MIN, TUNE_MAX);
const pct = (from: number, to: number): string => `${to >= from ? '+' : ''}${Math.round((to / from - 1) * 100)}%`;

/**
 * The next set from the waves verified runs on `cur` ended on, or null to keep it.
 * Typical runs too short → softer enemies and more coins; too long → the reverse.
 * The best runs too short → enemies that get through hit softer; too long → harder.
 */
export function propose(cur: Tune, waves: number[]): Proposal | null {
  if (waves.length < MIN_RUNS) return null;
  const sorted = [...waves].sort((a, b) => a - b);
  const seen: Seen = { runs: sorted.length, median: quantile(sorted, 0.5), p90: quantile(sorted, 0.9) };

  const m = clamp(miss(seen.median, MEDIAN_BAND) * 0.01, -MAX_STEP, MAX_STEP); // + = too hard
  const t = clamp(miss(seen.p90, TOP_BAND) * 0.005, -MAX_STEP, MAX_STEP);
  const next = { coins: knob(cur.coins * (1 + m)), hp: knob(cur.hp * (1 - m)), hit: knob(cur.hit * (1 - t)) };
  if (next.coins === cur.coins && next.hp === cur.hp && next.hit === cur.hit) return null;

  const why: string[] = [];
  if (m) why.push(`typical run ended at wave ${seen.median.toFixed(1)} (target ${MEDIAN_BAND.join('–')}): coins ${pct(cur.coins, next.coins)}, enemy health ${pct(cur.hp, next.hp)}`);
  if (t) why.push(`best tenth reached wave ${seen.p90.toFixed(1)} (target ${TOP_BAND.join('–')}): house hits ${pct(cur.hit, next.hit)}`);
  return { ...next, reason: `${why.join('; ')} (${seen.runs} runs)`, seen };
}
