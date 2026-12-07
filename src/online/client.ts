// Supabase: sign-in by email and the road leaderboard. Offline play works without it.
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { emit } from '../core/events';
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
  // a run finished while signed out is posted now
  const pending = store.getItem('pendingRun');
  if (pending) {
    store.removeItem('pendingRun');
    const run = JSON.parse(pending);
    await submitRun(run.road, run.wave);
  }
  listeners.forEach((fn) => fn());
  emit('changed');
}

export async function submitRun(road: number, wave: number): Promise<void> {
  const { sb, user, profile } = online;
  if (!sb) return;
  if (!user) return store.setItem('pendingRun', JSON.stringify({ road, wave }));
  const { error } = await sb.from('runs').insert({ road, wave });
  if (!error && profile) profile.best_road = Math.max(profile.best_road, road);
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
