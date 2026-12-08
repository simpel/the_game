// The run verifier: a small Node service beside the web container (docker-compose.prod.yml). It takes runs
// the clients posted (verify = 'pending'), replays each with the game's own simulation, and writes the
// verdict with the service-role key. Only runs it marks 'ok' reach the leaderboard (the road_on_run trigger).
import { createClient } from '@supabase/supabase-js';
import { SB_URL } from '../config/supabase';
import { SIM_VERSION } from '../sim/version';
import { replay, type Submitted } from './replay';

const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const URL = process.env.SUPABASE_URL || SB_URL;
const BATCH = 10;
const IDLE_MS = 5000;

const log = (...a: unknown[]): void => console.log(new Date().toISOString(), ...a);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

let stopping = false;
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => (stopping = true));

async function main(): Promise<void> {
  if (!KEY) {
    // don't crash-loop the deploy: say what's missing and wait to be configured
    log('SUPABASE_SERVICE_ROLE_KEY is not set; not verifying runs');
    while (!stopping) await sleep(60_000);
    return;
  }
  const sb = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  log(`verifier up, rules ${SIM_VERSION}`);
  while (!stopping) {
    const { data, error } = await sb
      .from('runs')
      .select('id,seed,sim,ticks,log,road,wave')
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
    for (const row of data as (Submitted & { id: number })[]) {
      const started = performance.now();
      let verdict;
      try {
        verdict = replay(row);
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
