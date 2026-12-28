// The account in the browser: who is playing and their profile, and posting this device's runs to the account.
// Every player has one: a guest account is made silently on the first visit (`ensurePlayer`), so guests have a
// name and a place on the board; signing in by email folds it into that account.
// Everything goes through server functions (online/api.ts); sign-in and sign-out through Better Auth
// (auth/client.ts). Offline play works without any of it.
import { SITE } from '../app/site';
import { authClient } from '../auth/client';
import { emit } from '../core/events';
import type { RunStats } from '../core/state';
import { history, type LocalRun, type Replay } from '../core/history';
import { record, store } from '../core/storage';
import { isApp } from '../platform/env';
import { token } from '../platform/token';
import { welcomeCard } from '../ui/Toast';
import { identify, track } from './analytics';
import { deleteMyAccount, myBest, myRanks, myRuns, postRuns, type Ranks } from './api';
import { reportGames } from './games';
import { createDuel } from './challenge';
import { forgetPhone } from './push';
import { fetchSession, type Profile, type SessionData, type SessionUser } from './session';
import { shareRun } from './share';
import { fetchTune } from './tune';

export type { Profile, Ranks };

export const online = {
  user: null as SessionUser | null,
  profile: null as Profile | null,
};

const listeners = new Set<() => void>();
/** Bumped on every sign-in, sign-out and profile change (React reads it with useSyncExternalStore). */
let version = 0;
const changed = (): void => {
  version++;
  listeners.forEach((fn) => fn());
};
/** Called after sign-in / sign-out and profile changes; returns the unsubscribe. */
export const onUserChange = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const onlineVersion = (): number => version;
/** After the profile changed here (a new name): listeners redraw. */
export const profileChanged = changed;

/** The apps keep who was playing on the device: they start with it, online or not (the website's page brings it). */
const LAST = 'session';
function lastSession(): SessionData | null {
  try {
    return JSON.parse(store.getItem(LAST) ?? 'null') as SessionData | null;
  } catch {
    return null;
  }
}

function apply(s: SessionData): void {
  if (isApp) store.setItem(LAST, JSON.stringify(s));
  online.user = s.user;
  online.profile = s.profile;
  if (s.user) identify(s.user.id);
  if (s.profile) record.submit(s.profile.best_road);
}

/**
 * What the server rendered with: who is signed in and their profile. Set before the first render, so the page
 * hydrates as it was served.
 */
export function seedSession(s: SessionData): void {
  apply((isApp && lastSession()) || s);
}

/** Counts a sign-in by email (link or code) once: seen in the session, whichever way it was made. */
function countSignIn(): void {
  const s = online.user?.signIn;
  if (!s || store.getItem('signInCounted') === String(s.at)) return;
  store.setItem('signInCounted', String(s.at));
  track(s.created ? 'account-created' : 'signed-in');
}

/** Says welcome after signing in (link, code or Apple), once per sign-in, on the menu. */
export function welcome(): void {
  const { user, profile } = online;
  const s = user?.signIn;
  if (!s || store.getItem('welcomed') === String(s.at)) return;
  store.setItem('welcomed', String(s.at));
  store.removeItem('signInPending'); // signed in by the link: no code to wait for
  const name = profile?.display_name;
  const best = profile?.best_road;
  welcomeCard(`Welcome${s.created ? '' : ' back'}${name ? `, ${name}` : ''}`, best ? `Your longest road is ${best}. Ready to beat it?` : 'Your towers are ready. Build your first road.');
}

let started = false;
/** Once, after the first page is up: the live tuning set, and runs played as a guest join the account. */
export function initOnline(): void {
  if (started) return;
  started = true;
  countSignIn(); // back from the link in the email
  void fetchTune().catch(() => {}); // offline: the last set seen stays
  // the server's cookie mirror of the device's best (start screen), for devices that played before it existed
  if (record.best) document.cookie = `roadBest=${record.best}; path=/; max-age=31536000; samesite=lax`;
  // makes the guest account first, if there is none; the apps first ask who is playing, and wait if there is no answer
  void (isApp ? askWho() : flushRuns());
  addEventListener('online', () => void (isApp ? askWho() : flushRuns())); // runs finished offline go up as soon as the connection is back
}

/** The apps, starting or back online: is it still the player they remember? */
async function askWho(): Promise<void> {
  const s = await fetchSession().catch(() => null);
  if (!s || s.down) return; // no answer: play on as whoever it was
  apply(s);
  countSignIn();
  changed();
  emit('changed');
  tellGames();
  await flushRuns();
}

let making: Promise<void> | null = null;
/**
 * No account on this device yet (first visit, or just signed out): make a guest one, silently. Offline it waits
 * for the next try; the game never waits for it.
 */
function ensurePlayer(): Promise<void> {
  if (online.user) return Promise.resolve();
  return (making ??= (async () => {
    try {
      const { error } = await authClient.signIn.anonymous();
      if (error) throw error;
      apply(await fetchSession());
      changed();
      emit('changed');
    } catch (e) {
      console.warn('[account] no guest account yet:', e);
    }
  })().finally(() => (making = null)));
}

/** Asks the server who is playing now (after signing in or out), and posts any waiting runs. */
export async function refreshSession(): Promise<void> {
  apply(await fetchSession());
  countSignIn();
  changed();
  emit('changed');
  await flushRuns(); // runs played as a guest join the account now
}

/** Signs out of the email account: the device plays on as a new guest. */
export async function signOut(): Promise<void> {
  await forgetPhone().catch(() => {}); // what this account is told isn't for the next one here
  await authClient.signOut();
  if (isApp) token.clear();
  apply(await fetchSession());
  await ensurePlayer();
  await refreshSession();
}

/** Deletes the account and what this device keeps of it (not the settings), then starts over as a new guest. */
export async function deleteAccount(): Promise<void> {
  await deleteMyAccount();
  history.clear();
  record.clear();
  if (isApp) token.clear();
  for (const key of [LAST, 'signInCounted', 'welcomed', 'signInPending', 'hiddenNames', 'push']) store.removeItem(key);
  // a fresh page: nothing of the old account is left in memory. A moment first, for the apps' lasting copy to clear
  setTimeout(() => location.replace('/'), 300);
  await new Promise(() => {}); // the button stays busy till then
}

let flushing: Promise<void> | null = null;
/**
 * Posts every run not yet on the server, in one call, on the player's account (guest or not; on none if there is
 * no account yet, and the next account claims them). Kept on the device for next time on failure.
 */
function flushRuns(): Promise<void> {
  return (flushing ??= (async () => {
    await ensurePlayer();
    const { user } = online;
    const waiting = history.pending();
    const runs = waiting.filter((r) => !r.posted);
    const claim = user ? waiting.filter((r) => r.posted).map((r) => r.id) : [];
    if (!runs.length && !claim.length) return;
    try {
      await postRuns({
        data: {
          runs: runs.map((r) => ({
            client_id: r.id, road: r.road, wave: r.wave, created_at: r.at, stats: r.stats ?? null,
            // the verifier replays these; only a replayed run reaches the board
            seed: r.replay?.seed ?? null, sim: r.replay?.sim ?? null, ticks: r.replay?.ticks ?? null, log: r.replay?.log ?? null,
            tune_id: r.replay?.tune ?? null, challenge_id: r.replay?.challenge ?? null,
          })),
          claim,
        },
      });
    } catch (e) {
      console.warn('[runs] not posted, kept on this device:', e);
      return; // offline or signed out meanwhile: they stay on the device
    }
    history.markPosted([...runs.map((r) => r.id), ...claim], user?.id);
    // the board's best moves once the verifier has replayed them: ask again in a while
    if (user) setTimeout(() => {
        void refreshBest();
        tellGames();
      }, 20_000);
  })().finally(() => (flushing = null)));
}

/** Game Center hears of what is verified by now; missed, it comes next time. */
const tellGames = (): void => void reportGames().catch((e) => console.warn('[games]', e));

/** The profile's best road (written by the database once runs are verified). */
async function refreshBest(): Promise<void> {
  const { user, profile } = online;
  if (!user || !profile) return;
  const best = await myBest().catch(() => null);
  if (best == null || best === profile.best_road || online.profile !== profile) return;
  profile.best_road = best;
  changed();
}

export async function submitRun(road: number, wave: number, stats: RunStats, replay: Replay): Promise<void> {
  lastRun = { id: history.add({ road, wave, at: new Date().toISOString(), stats, replay }), replay };
  await flushRuns();
}

/** The run that just ended, for its link. */
let lastRun: { id: string; replay: Replay } | null = null;

/**
 * The finished run's own link (/r/<id>), with `image` (a PNG data URL) as its preview. Null when it has none: offline,
 * or a run that isn't posted (dev cheats). `log` (the run's own `S.log`) says which run is meant.
 */
export async function runLink(log: Replay['log'], image: string): Promise<string | null> {
  const run = lastRun;
  if (!run || run.replay.log !== log) return null;
  await flushRuns(); // the server has to know the run first
  const id = await shareRun({ data: { client_id: run.id, image: image.slice(image.indexOf(',') + 1) } }).catch(() => null);
  return id && `${SITE}/r/${id}`;
}

/**
 * The finished run as a challenge friends can play (/c/<id>, or the weekly one it was played in); `image` is its link's
 * preview. Null when it can't be one: offline, dev cheats, or the rules have changed since.
 */
export async function duelLink(log: Replay['log'], image: string): Promise<string | null> {
  const run = lastRun;
  if (!run || run.replay.log !== log) return null;
  await runLink(log, image); // posts the run and keeps its picture
  const c = await createDuel({ data: { client_id: run.id } }).catch(() => null);
  return c && (c.kind === 'weekly' ? `${SITE}/weekly` : `${SITE}/c/${c.id}`);
}

/** One of the player's finished runs. */
export interface MyRun {
  road: number;
  wave: number;
  at: string;
  stats: RunStats | null;
  /** The verifier's verdict ('ok' is on the board); null for runs only on this device. */
  verify: string | null;
}

const fromLocal = (r: LocalRun): MyRun => ({ road: r.road, wave: r.wave, at: r.at, stats: r.stats ?? null, verify: null });

/**
 * The player's latest runs (newest first), leaderboard rank and run count: the account's runs (guest or not)
 * plus any still waiting to be posted; with no account yet, or when the server can't be reached, the device's
 * runs not on any account (rank 0).
 */
export async function fetchMine(): Promise<{ runs: MyRun[]; rank: number; total: number }> {
  const pending = history.pending();
  const offline = { runs: pending.map(fromLocal), rank: 0, total: pending.length };
  if (!online.user) return offline;
  const res = await myRuns().catch(() => null);
  if (!res) return offline;
  const onServer = new Set(res.runs.map((r) => r.client_id));
  const waiting = pending.filter((r) => !onServer.has(r.id)).map(fromLocal); // posted, but the reply was lost
  const runs = [...waiting, ...res.runs.map((r) => ({ road: r.road, wave: r.wave, at: r.at, stats: r.stats, verify: r.verify }))].sort((a, b) => (a.at < b.at ? 1 : -1));
  return { runs, rank: res.rank, total: res.total + waiting.length };
}

/** Where the player stands among all players, per stat (verified runs); null with no account yet or offline. */
export const fetchRanks = (): Promise<Ranks | null> => (online.user ? myRanks() : Promise.resolve(null));
