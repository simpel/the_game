// The tuner: once a season ends, looks at how its verified runs went and starts the next season with the next
// set (docs/balance-levers.md, step 7). One global set for everyone, frozen for the whole season, so every run on
// a season's board is played under the same numbers. Small steps, and only with enough runs, so it can't chase noise.
// The target isn't fixed: it rises as players get more practised (a log curve, so it levels off), so getting
// better shows up as longer runs instead of being tuned away.
import { TUNE_MAX, TUNE_MIN, type Tune } from '../core/tune';

/** Runs needed in a season before the tuner changes the numbers for the next one. */
export const MIN_RUNS = 40;
/** Where the typical run should end (waves) for players new to the game… */
export const MEDIAN_BAND = [12, 15] as const;
/** …and how far the best tenth should get. */
export const TOP_BAND = [25, 35] as const;
/** The target climbs `GROWTH` × ln(1 + practice / `PRACTICE`) waves, at most `MAX_RISE`; the best tenth's by `TOP_RISE` × that. */
const GROWTH = 2.6;
const PRACTICE = 20;
const MAX_RISE = 7;
const TOP_RISE = 1.4;

export type Band = readonly [number, number];
export interface Target {
  median: Band;
  top: Band;
}

/** When the season that started at `start` ends: the first moment of the next Monday, UTC. */
export function seasonEnd(start: Date): Date {
  const days = (8 - start.getUTCDay()) % 7 || 7;
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + days));
}

/** The target for players with this much practice: the median number of verified runs, all time, of a season's players. */
export function target(practice: number): Target {
  const rise = Math.min(MAX_RISE, GROWTH * Math.log(1 + Math.max(0, practice) / PRACTICE));
  const up = (b: Band, by: number): Band => [Math.round((b[0] + by) * 10) / 10, Math.round((b[1] + by) * 10) / 10];
  return { median: up(MEDIAN_BAND, rise), top: up(TOP_BAND, rise * TOP_RISE) };
}

/** Largest change to a knob in one step (share). */
const MAX_STEP = 0.05;

/**
 * What a coin in the house's missiles should do, in tower coins (damage per coin against the damage towers'). Above 1:
 * the launcher reaches only the last stretch and can't be built twice. Scripted runs showed that over ~2.6 pouring
 * coins into it beats a mixed defence, and under ~1.5 it is not worth buying.
 */
export const WORTH_BAND = [1.8, 2.6] as const;
/** Runs with missiles needed before the missile knob moves. */
export const MIN_WORTH_RUNS = 20;
/** The knob's own largest step: this is measured directly, not guessed from how far runs got. */
const WORTH_STEP = 0.3;
/** Worth moves about with the square of the knob (it scales the damage and the levels' growth), so correct by the root. */
const worthFix = (worth: number): number => {
  const [lo, hi] = WORTH_BAND;
  const aim = worth > hi ? hi : worth < lo ? lo : worth;
  return clamp(Math.sqrt(aim / Math.max(worth, 0.01)), 1 - WORTH_STEP, 1 + WORTH_STEP);
};

interface Seen {
  runs: number;
  median: number;
  p90: number;
  /** The season players' median count of verified runs, all time, and the target it set. */
  practice: number;
  target: Target;
  /** Runs with enough missiles to measure, and the median worth of a missile coin in them (null: none). */
  worthRuns: number;
  worth: number | null;
}

export interface Proposal {
  coins: number;
  hp: number;
  hit: number;
  guard: number;
  reason: string;
  seen: Seen;
}

/** The `q` quantile of sorted numbers (linear between neighbours, like Postgres percentile_cont). */
function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/** How far `v` is below (+) or above (−) a band; 0 inside it. */
const miss = (v: number, [lo, hi]: Band): number => (v < lo ? lo - v : v > hi ? hi - v : 0);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const knob = (v: number): number => clamp(Math.round(v * 100) / 100, TUNE_MIN, TUNE_MAX);
const pct = (from: number, to: number): string => `${to >= from ? '+' : ''}${Math.round((to / from - 1) * 100)}%`;

/**
 * The next season's set from the waves the ended season's verified runs ended on, against the target for players
 * with `practice`. Always a set: the same numbers when the runs hit the target (or were too few to judge).
 * Typical runs too short → softer enemies and more coins; too long → the reverse.
 * The best runs too short → enemies that get through hit softer; too long → harder.
 * `worths`: per run with missiles, what a missile coin did against a tower coin; out of its band → missiles weaker or stronger.
 */
export function propose(cur: Tune, waves: number[], practice: number, worths: number[] = []): Proposal {
  const sorted = [...waves].sort((a, b) => a - b);
  const goal = target(practice);
  const byWorth = [...worths].sort((a, b) => a - b);
  const worth = byWorth.length ? quantile(byWorth, 0.5) : null;
  const seen: Seen = { runs: sorted.length, median: quantile(sorted, 0.5), p90: quantile(sorted, 0.9), practice, target: goal, worthRuns: byWorth.length, worth };
  const aim = `target: typical run ${goal.median.join('–')}, best tenth ${goal.top.join('–')}`;
  const same = (why: string): Proposal => ({ coins: cur.coins, hp: cur.hp, hit: cur.hit, guard: cur.guard, reason: `New season, same numbers: ${why}`, seen });
  if (sorted.length < MIN_RUNS) return same(`only ${sorted.length} verified runs last season, ${MIN_RUNS} needed to judge (${aim})`);

  const m = clamp(miss(seen.median, goal.median) * 0.01, -MAX_STEP, MAX_STEP); // + = too hard
  const t = clamp(miss(seen.p90, goal.top) * 0.005, -MAX_STEP, MAX_STEP);
  const next = { coins: knob(cur.coins * (1 + m)), hp: knob(cur.hp * (1 - m)), hit: knob(cur.hit * (1 - t)), guard: worth != null && byWorth.length >= MIN_WORTH_RUNS ? knob(cur.guard * worthFix(worth)) : cur.guard };
  if (next.coins === cur.coins && next.hp === cur.hp && next.hit === cur.hit && next.guard === cur.guard)
    return same(`typical run ended at wave ${seen.median.toFixed(1)}, best tenth at ${seen.p90.toFixed(1)}, on target (${aim}; ${seen.runs} runs)`);

  const why: string[] = [];
  if (m) why.push(`typical run ended at wave ${seen.median.toFixed(1)} (target ${goal.median.join('–')}): coins ${pct(cur.coins, next.coins)}, enemy health ${pct(cur.hp, next.hp)}`);
  if (t) why.push(`best tenth reached wave ${seen.p90.toFixed(1)} (target ${goal.top.join('–')}): house hits ${pct(cur.hit, next.hit)}`);
  if (next.guard !== cur.guard) why.push(`a coin in missiles did ${worth!.toFixed(1)}× a tower coin's damage (target ${WORTH_BAND.join('–')}×): missile power ${pct(cur.guard, next.guard)}`);
  return { ...next, reason: `New season: ${why.join('; ')} (${seen.runs} runs)`, seen };
}
