// Supabase: sign-in by email and the road leaderboard. Offline play works without it.
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { emit } from '../core/events';
import type { RunStats } from '../core/state';
import { record, store } from '../core/storage';
import { setDevRole } from '../ui/devMenu';

const SB_URL = 'https://frlbhtyapcqzmfqdrumu.supabase.co';
const SB_KEY = 'sb_publishable_2L4RBlsSfe4kMGsZfzOPrA_z5BpZL6A'; // publishable key: safe to ship, access is enforced by RLS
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
    online.sb = createClient(SB_URL, SB_KEY);
  } catch {
    return false; // e.g. storage blocked in a sandboxed preview: play offline
  }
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

/** A finished run not yet on the server: played as a guest, offline, or its post failed. */
interface SavedRun {
  road: number;
  wave: number;
  at: string; // when it was played, kept as the run's created_at
  stats?: RunStats;
}

const RUNS_KEY = 'guestRuns';
const MAX_SAVED = 100;

function savedRuns(): SavedRun[] {
  try {
    const runs: SavedRun[] = JSON.parse(store.getItem(RUNS_KEY) || '[]');
    // the older single-run key, from before every guest run was kept
    const old = store.getItem('pendingRun');
    if (old) {
      runs.push({ ...JSON.parse(old), at: new Date().toISOString() });
      store.removeItem('pendingRun');
      store.setItem(RUNS_KEY, JSON.stringify(runs));
    }
    return Array.isArray(runs) ? runs : [];
  } catch {
    return [];
  }
}

function saveRun(run: SavedRun): void {
  // past the cap, keep the best runs: they are what the board shows
  const runs = [...savedRuns(), run].sort((a, b) => b.road - a.road).slice(0, MAX_SAVED);
  store.setItem(RUNS_KEY, JSON.stringify(runs));
}

let flushing: Promise<void> | null = null;
/** Posts every saved run to the signed-in account, in one insert; kept on failure for next time. */
function flushRuns(): Promise<void> {
  return (flushing ??= (async () => {
    const { sb, user, profile } = online;
    const runs = savedRuns().filter((r) => r.road >= 0 && r.road <= 10000 && r.wave >= 1 && r.wave <= 1000);
    if (!sb || !user || !runs.length) return; // guests keep their runs until they sign in
    let { error } = await sb.from('runs').insert(runs.map((r) => ({ road: r.road, wave: r.wave, created_at: r.at, stats: r.stats ?? null })));
    // the stats column comes with a migration: until it is applied, post the runs without them
    if (error) ({ error } = await sb.from('runs').insert(runs.map((r) => ({ road: r.road, wave: r.wave, created_at: r.at }))));
    if (error) return;
    store.removeItem(RUNS_KEY);
    if (profile) profile.best_road = Math.max(profile.best_road, ...runs.map((r) => r.road));
  })().finally(() => (flushing = null)));
}

export async function submitRun(road: number, wave: number, stats?: RunStats): Promise<void> {
  saveRun({ road, wave, at: new Date().toISOString(), stats });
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
}

/** The signed-in player's latest runs (newest first) and leaderboard rank, or null when offline / signed out. */
export async function fetchMine(): Promise<{ runs: MyRun[]; rank: number; total: number } | null> {
  const { sb, user, profile } = online;
  if (!sb || !user) return null;
  const q = (cols: string) => sb.from('runs').select(cols, { count: 'exact' }).eq('user_id', user.id).order('created_at', { ascending: false }).limit(200);
  let res = await q('road,wave,created_at,stats');
  if (res.error) res = await q('road,wave,created_at'); // before the stats migration
  if (res.error || !res.data) return null;
  const runs = (res.data as unknown as { road: number; wave: number; created_at: string; stats?: RunStats | null }[]).map((r) => ({
    road: r.road, wave: r.wave, at: r.created_at, stats: r.stats ?? null,
  }));
  let rank = 0;
  if (profile && profile.best_road > 0) {
    const { count } = await sb.from('profiles').select('id', { count: 'exact', head: true }).gt('best_road', profile.best_road);
    rank = (count ?? 0) + 1;
  }
  return { runs, rank, total: res.count ?? runs.length };
}
