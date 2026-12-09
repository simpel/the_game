// Supabase: sign-in by email and the road leaderboard. Offline play works without it.
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { backend } from './backend';
import { emit } from '../core/events';
import type { RunStats } from '../core/state';
import { history, type LocalRun, type Replay } from '../core/history';
import { record } from '../core/storage';
import { setDevRole } from '../ui/devMenu';
import { fetchTune } from './tune';

/** True once the magic-link email template includes {{ .Token }} (needs custom SMTP on the free tier). */
export const OTP_CODE = false;

export interface Profile {
  display_name: string;
  best_road: number;
  role: string | null;
}

export const online = {
  sb: null as SupabaseClient | null,
  user: null as User | null,
  profile: null as Profile | null,
};

const listeners: (() => void)[] = [];
/** Called after sign-in / sign-out once the profile is loaded. */
export const onUserChange = (fn: () => void): void => void listeners.push(fn);

export function initOnline(): boolean {
  try {
    // Stay signed in: the session (a refresh token that never expires, swapped for a fresh one before each
    // access token runs out) lives in localStorage; the magic-link redirect is read from the URL.
    online.sb = createClient(backend().url, backend().key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    // Ask the browser not to evict that storage when it is short on space or the site goes unused (Safari, Firefox).
    void navigator.storage?.persist?.().catch(() => {});
  } catch {
    return false; // e.g. storage blocked in a sandboxed preview: play offline
  }
  void fetchTune(online.sb).catch(() => {}); // offline: the last set seen stays
  online.sb.auth.onAuthStateChange((_event, session) => {
    const u = session?.user ?? null;
    if (u?.id === online.user?.id) return;
    online.user = u;
    setTimeout(loadProfile, 0); // no awaits inside the auth callback
  });
  return true;
}

async function fetchProfile(id: string) {
  return (await online.sb!.from('profiles').select('display_name,best_road,role').eq('id', id).maybeSingle()).data as Profile | null;
}

async function loadProfile(): Promise<void> {
  online.profile = null;
  listeners.forEach((fn) => fn());
  const { sb, user } = online;
  if (!sb || !user) return setDevRole(false);
  let profile = await fetchProfile(user.id);
  if (!profile) {
    await sb.from('profiles').insert({ id: user.id });
    profile = await fetchProfile(user.id);
  }
  online.profile = profile;
  setDevRole(profile?.role === 'dev');
  if (profile) record.submit(profile.best_road);
  await flushRuns(); // runs played as a guest join the account now
  listeners.forEach((fn) => fn());
  emit('changed');
}

let flushing: Promise<void> | null = null;
/** Posts every run not yet on an account to the signed-in one, in one upsert; kept for next time on failure. */
function flushRuns(): Promise<void> {
  return (flushing ??= (async () => {
    const { sb, user } = online;
    const runs = history.pending();
    if (!sb || !user || !runs.length) return; // guests keep their runs until they sign in
    // client_id makes a retry after a lost reply a no-op
    const { error } = await sb.from('runs').upsert(
      runs.map((r) => ({
        client_id: r.id, road: r.road, wave: r.wave, created_at: r.at, stats: r.stats ?? null,
        // the verifier replays these; only a replayed run reaches the board
        seed: r.replay?.seed ?? null, sim: r.replay?.sim ?? null, ticks: r.replay?.ticks ?? null, log: r.replay?.log ?? null,
        tune_id: r.replay?.tune ?? null,
      })),
      { onConflict: 'user_id,client_id', ignoreDuplicates: true },
    );
    if (error) return;
    history.markSynced(runs.map((r) => r.id), user.id);
    // the board's best moves once the verifier has replayed them: ask again in a while
    setTimeout(() => void refreshBest(), 20_000);
  })().finally(() => (flushing = null)));
}

// runs finished offline go up as soon as the connection is back
addEventListener('online', () => void flushRuns());

/** The profile's best road (written by the server once runs are verified). */
async function refreshBest(): Promise<void> {
  const { user, profile } = online;
  if (!user || !profile) return;
  const fresh = await fetchProfile(user.id);
  if (!fresh || fresh.best_road === profile.best_road || online.profile !== profile) return;
  profile.best_road = fresh.best_road;
  listeners.forEach((fn) => fn());
}

export async function submitRun(road: number, wave: number, stats: RunStats, replay: Replay): Promise<void> {
  history.add({ road, wave, at: new Date().toISOString(), stats, replay });
  await flushRuns();
}

export interface BoardRow {
  id: string;
  display_name: string;
  best_road: number;
  rank: number;
}

/** Top 8, plus the signed-in player's own row if they are further down. */
export async function fetchBoard(): Promise<BoardRow[] | null> {
  const { sb, user, profile } = online;
  if (!sb) return null;
  const { data, error } = await sb.from('profiles').select('id,display_name,best_road').gt('best_road', 0).order('best_road', { ascending: false }).limit(8);
  if (error || !data) return null;
  const rows: BoardRow[] = data.map((r, i) => ({ ...(r as Omit<BoardRow, 'rank'>), rank: i + 1 }));
  if (user && profile && profile.best_road > 0 && !rows.some((r) => r.id === user.id)) {
    const { count } = await sb.from('profiles').select('id', { count: 'exact', head: true }).gt('best_road', profile.best_road);
    rows.push({ id: user.id, display_name: profile.display_name, best_road: profile.best_road, rank: (count ?? 0) + 1 });
  }
  return rows;
}

/** One of the signed-in player's finished runs. */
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
 * The player's latest runs (newest first), leaderboard rank and run count. Signed out, or when the server
 * can't be reached, this is the device's runs not on any account (rank 0); signed in, the account's runs
 * plus any still waiting to be posted.
 */
export async function fetchMine(): Promise<{ runs: MyRun[]; rank: number; total: number }> {
  const { sb, user, profile } = online;
  const pending = history.pending();
  const offline = { runs: pending.map(fromLocal), rank: 0, total: pending.length };
  if (!sb || !user) return offline;
  const res = await sb.from('runs').select('road,wave,created_at,stats,client_id,verify', { count: 'exact' }).eq('user_id', user.id).order('created_at', { ascending: false }).limit(200);
  if (res.error || !res.data) return offline;
  const posted = res.data as { road: number; wave: number; created_at: string; stats: RunStats | null; client_id: string | null; verify: string }[];
  const onServer = new Set(posted.map((r) => r.client_id));
  const waiting = pending.filter((r) => !onServer.has(r.id)).map(fromLocal); // posted, but the reply was lost
  const runs = [...waiting, ...posted.map((r) => ({ road: r.road, wave: r.wave, at: r.created_at, stats: r.stats, verify: r.verify }))].sort((a, b) => (a.at < b.at ? 1 : -1));
  let rank = 0;
  if (profile && profile.best_road > 0) {
    const { count } = await sb.from('profiles').select('id', { count: 'exact', head: true }).gt('best_road', profile.best_road);
    rank = (count ?? 0) + 1;
  }
  return { runs, rank, total: (res.count ?? posted.length) + waiting.length };
}

/** Where the signed-in player stands among all players, per stat (verified runs); null for guests or offline. */
export interface Ranks {
  players: number;
  /** Place by the average of every stat's place. */
  overall: number;
  runs: number;
  avg_road: number;
  best_wave: number;
  kills: number;
  clean: number;
  longest: number;
}
export async function fetchRanks(): Promise<Ranks | null> {
  const { sb, user } = online;
  if (!sb || !user) return null;
  const { data, error } = await sb.rpc('my_ranks');
  const row = !error && Array.isArray(data) ? data[0] : null;
  return row ? (Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)])) as unknown as Ranks) : null;
}

