// Every finished run, kept on this device: guests keep their history, and runs wait here until they are
// on an account. A run carries the id of the account it was synced to, so another account signing in on
// the same device never inherits it, and a guest never sees an account's runs after it signs out.
// Read from storage on every call (no cache), so two open tabs don't overwrite each other's runs.
import type { Action } from '../sim/log';
import type { RunStats } from './state';
import { store } from './storage';

/** A run's seed, rules version, steps played and every action: replayed by the verifier. */
export interface Replay {
  seed: number;
  sim: string;
  ticks: number;
  log: Action[];
  /** The `tunes` row it was played under (absent on runs from before live tuning: the first set). */
  tune?: number;
  /** The challenge it was played in (online/challenge.ts). */
  challenge?: string;
}

export interface LocalRun {
  /** Made on this device; the run's identity on the server too (unique per account). */
  id: string;
  road: number;
  wave: number;
  /** When it was played (ISO), kept as the run's created_at. */
  at: string;
  stats?: RunStats;
  /** What the verifier needs to replay it (absent on runs from before it). */
  replay?: Replay;
  /** The account it has been posted to; absent while it is on no account. */
  sync?: string;
  /** On the server without an account (posted by a guest): the next sign-in claims it. */
  posted?: boolean;
}

const KEY = 'runHistory';
const LEGACY = 'guestRuns'; // runs waiting for an account, before the history was kept
const OLDEST = 'pendingRun'; // the single run before that
const MAX = 500;

const newId = (): string =>
  crypto.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));

const valid = (r: LocalRun): boolean => !!r && r.road >= 0 && r.road <= 10000 && r.wave >= 1 && r.wave <= 1000 && !!r.at;

function parse(key: string): LocalRun[] {
  try {
    const v = JSON.parse(store.getItem(key) || '[]');
    // the single pending run had no timestamp: it counts as played now
    return (Array.isArray(v) ? v : [v]).map((r) => (r && !r.at ? { ...r, at: new Date().toISOString() } : r)).filter(valid);
  } catch {
    return [];
  }
}

function load(): LocalRun[] {
  const runs = parse(KEY);
  const old = [...parse(LEGACY), ...parse(OLDEST)]; // the older keys come in as runs not yet posted
  let dirty = runs.some((r) => !r.id);
  if (old.length) {
    for (const r of old) runs.push({ ...r, sync: undefined });
    store.removeItem(LEGACY);
    store.removeItem(OLDEST);
    dirty = true;
  }
  if (dirty) save(runs);
  return runs;
}

function save(runs: LocalRun[]): void {
  for (const r of runs) r.id ??= newId();
  runs.sort((a, b) => (a.at < b.at ? 1 : -1)); // newest first
  // over the cap, drop the oldest runs already on an account first, then the oldest of the rest
  for (let i = runs.length - 1; i >= 0 && runs.length > MAX; i--) if (runs[i].sync) runs.splice(i, 1);
  runs.length = Math.min(runs.length, MAX);
  try {
    store.setItem(KEY, JSON.stringify(runs));
  } catch {} // storage full: keep playing
}

export const history = {
  /** Runs not yet on any account, newest first: a guest's history, and what the next sync posts. */
  pending: (): LocalRun[] => load().filter((r) => !r.sync),
  /** Keeps a finished run; returns its id. */
  add(run: Omit<LocalRun, 'id' | 'sync'>): string {
    const runs = load();
    const id = newId();
    runs.push({ ...run, id });
    save(runs);
    return id;
  },
  /** The account was deleted: its runs here go too. */
  clear: (): void => [KEY, LEGACY, OLDEST].forEach((k) => store.removeItem(k)),
  /** These are on the server: on the account `userId`, or (none) on no account yet. */
  markPosted(ids: string[], userId?: string): void {
    const done = new Set(ids);
    const runs = load();
    for (const r of runs)
      if (done.has(r.id)) {
        if (userId) {
          r.sync = userId;
          delete r.posted;
        } else r.posted = true;
        delete r.replay; // the server has it; logs are the bulk of what's stored here
      }
    save(runs);
  },
};
