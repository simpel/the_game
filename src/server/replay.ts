// Replays a run from its seed and action log with the game's own simulation, headless. The result is what
// the run really scored; a log the game refuses, or one that never ends the run, is not a played game.
import { roadLength, S, type RunStats } from '../core/state';
import { DEFAULT_TUNE, type Tune } from '../core/tune';
import { apply, type Action } from '../sim/log';
import { newRun, simStep } from '../sim/run';
import { SIM_VERSION } from '../sim/version';

/** Longest run replayed: 4 hours of game time. */
const MAX_TICKS = 60 * 60 * 60 * 4;

export interface Submitted {
  seed: number | null;
  sim: string | null;
  ticks: number | null;
  log: unknown;
  road: number;
  wave: number;
  /** The live tuning it was played under (the `tunes` row); runs from before it play the first set. */
  tune?: Tune | null;
}

export type Verdict =
  | { verify: 'ok'; road: number; wave: number; ticks: number; worth: typeof S.worth; stats: RunStats }
  | { verify: 'nolog' | 'version' | 'invalid' | 'mismatch'; reason: string; road?: number; wave?: number };

const isAction = (a: unknown): a is Action =>
  Array.isArray(a) && Number.isInteger(a[0]) && a[0] >= 0 && typeof a[1] === 'string' && a.length <= 6 && a.slice(2).every((v) => typeof v === 'number' || typeof v === 'string');

export function replay(run: Submitted): Verdict {
  if (run.seed == null || !Array.isArray(run.log) || run.ticks == null) return { verify: 'nolog', reason: 'no replay data' };
  if (run.sim !== SIM_VERSION) return { verify: 'version', reason: `played on ${run.sim}, verifier has ${SIM_VERSION}` };
  if (!Number.isInteger(run.seed) || run.seed <= 0 || !Number.isInteger(run.ticks) || run.ticks < 0 || run.ticks > MAX_TICKS)
    return { verify: 'invalid', reason: 'bad seed or ticks' };
  const log = run.log as unknown[];
  if (!log.every(isAction)) return { verify: 'invalid', reason: 'malformed action' };

  newRun(run.seed, run.tune ?? DEFAULT_TUNE);
  let i = 0;
  while (S.phase === 'play') {
    for (; i < log.length && log[i][0] === S.tick; i++)
      if (!apply(log[i])) return { verify: 'invalid', reason: `refused action ${i} at tick ${S.tick}: ${JSON.stringify(log[i])}` };
    if (i < log.length && log[i][0] < S.tick) return { verify: 'invalid', reason: `action ${i} out of order` };
    if (S.tick > run.ticks) return { verify: 'invalid', reason: `still standing after ${run.ticks} ticks` };
    simStep();
  }
  if (i < log.length) return { verify: 'invalid', reason: `${log.length - i} actions after the end` };
  const road = roadLength();
  if (road !== run.road || S.wave !== run.wave)
    return { verify: 'mismatch', reason: `claimed road ${run.road} wave ${run.wave}, replay ${road} / ${S.wave}`, road, wave: S.wave };
  return { verify: 'ok', road, wave: S.wave, ticks: S.tick, worth: S.worth, stats: S.stats };
}
