// The run verifier: a small Node service beside the web container (docker-compose.prod.yml). It takes runs
// the clients posted (verify = 'pending'), replays each with the game's own simulation, and writes the
// verdict with a Supabase secret key. Only runs it marks 'ok' reach the leaderboard (the road_on_run trigger).
// It also runs the tuner (tuner.ts) every hour: the live tuning moves from the runs it has verified.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SB_URL } from '../config/supabase';
import { SIM_VERSION } from '../sim/version';
import { toTune, type Tune } from '../core/tune';
import { replay, type Submitted } from './replay';
import { MIN_HOURS, propose } from './tuner';

const KEY = process.env.SUPABASE_SECRET_KEY;
const URL = process.env.SUPABASE_URL || SB_URL;
const BATCH = 10;
const IDLE_MS = 5000;
const TUNE_EVERY_MS = 60 * 60 * 1000;
/** A run on a retired set still counts this long after it was retired (runs finished offline, posted later). */
const GRACE_MS = 3 * 24 * 60 * 60 * 1000;

const log = (...a: unknown[]): void => console.log(new Date().toISOString(), ...a);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

let stopping = false;
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => (stopping = true));

type TuneRow = Tune & { retired_at: string | null };
const tunes = new Map<number, TuneRow>();

/** The `tunes` row `id`, from the cache or fetched (rows never change, except being retired); null if there is
 *  no such row, undefined if it couldn't be read just now. */
async function tuneRow(sb: SupabaseClient, id: number): Promise<TuneRow | null | undefined> {
  const known = tunes.get(id);
  if (known && !known.retired_at) tunes.delete(id); // may have been retired since: read it again
  else if (known) return known;
  const { data, error } = await sb.from('tunes').select('id,coins,hp,hit,retired_at').eq('id', id).maybeSingle();
  if (error) return undefined;
  const tune = toTune(data);
  if (!tune) return null;
  const row = { ...tune, retired_at: (data as { retired_at: string | null }).retired_at };
  tunes.set(id, row);
  return row;
}

/** One look by the tuner: judge the live set from its verified runs on these rules, and start the next if needed. */
async function tuneTick(sb: SupabaseClient): Promise<void> {
  const { data: live, error } = await sb.from('tunes').select('id,coins,hp,hit,created_at').is('retired_at', null).maybeSingle();
  const cur = toTune(live);
  if (error || !cur) return log('tuner: no live set', error?.message ?? '');
  if (Date.now() - Date.parse((live as { created_at: string }).created_at) < MIN_HOURS * 3600_000) return;
  const { data: runs, error: rerr } = await sb.from('runs').select('wave').eq('tune_id', cur.id).eq('verify', 'ok').eq('sim', SIM_VERSION).limit(10_000);
  if (rerr) return log('tuner: read failed:', rerr.message);
  const next = propose(cur, (runs as { wave: number }[]).map((r) => r.wave));
  if (!next) return log(`tuner: set ${cur.id} stays (${runs.length} runs)`);
  const { data: id, error: werr } = await sb.rpc('advance_tune', {
    from_id: cur.id, new_coins: next.coins, new_hp: next.hp, new_hit: next.hit, why: next.reason, seen: next.seen,
  });
  log(werr ? `tuner: write failed: ${werr.message}` : `tuner: set ${id} — ${next.reason}`);
}

async function main(): Promise<void> {
  if (!KEY) {
    // don't crash-loop the deploy: say what's missing and wait to be configured
    log('SUPABASE_SECRET_KEY is not set; not verifying runs');
    while (!stopping) await sleep(60_000);
    return;
  }
  const sb = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  log(`verifier up, rules ${SIM_VERSION}`);
  let tunedAt = 0;
  while (!stopping) {
    if (Date.now() - tunedAt > TUNE_EVERY_MS) {
      tunedAt = Date.now();
      await tuneTick(sb).catch((e) => log('tuner threw:', (e as Error).message));
    }
    const { data, error } = await sb
      .from('runs')
      .select('id,seed,sim,ticks,log,road,wave,tune_id')
      .eq('verify', 'pending')
      .order('created_at', { ascending: true })
      .limit(BATCH);
    if (error) {
      log('read failed:', error.message);
      await sleep(IDLE_MS * 3);
      continue;
    }
    if (!data.length) {
      await sleep(IDLE_MS);
      continue;
    }
    for (const row of data as (Submitted & { id: number; tune_id: number | null })[]) {
      const tune = row.tune_id == null ? null : await tuneRow(sb, row.tune_id);
      if (tune === undefined) {
        log(`run ${row.id}: tuning set ${row.tune_id} unreadable, trying later`);
        await sleep(IDLE_MS);
        break;
      }
      const started = performance.now();
      let verdict;
      try {
        if (row.tune_id != null && !tune) verdict = { verify: 'invalid' as const, reason: `unknown tuning set ${row.tune_id}` };
        else if (tune?.retired_at && Date.now() - Date.parse(tune.retired_at) > GRACE_MS)
          verdict = { verify: 'version' as const, reason: `tuning set ${tune.id} was retired ${tune.retired_at}` };
        else verdict = replay({ ...row, tune });
      } catch (e) {
        verdict = { verify: 'invalid' as const, reason: `replay threw: ${(e as Error).message}` };
      }
      const ms = Math.round(performance.now() - started);
      const reason = verdict.verify === 'ok' ? null : verdict.reason;
      const { error: werr } = await sb
        .from('runs')
        .update({ verify: verdict.verify, verify_note: reason, verified_at: new Date().toISOString() })
        .eq('id', row.id)
        .eq('verify', 'pending');
      log(`run ${row.id}: ${verdict.verify} in ${ms} ms${reason ? ` (${reason})` : ''}${werr ? ` — write failed: ${werr.message}` : ''}`);
      if (stopping) break;
    }
  }
  log('verifier stopped');
}

void main();
