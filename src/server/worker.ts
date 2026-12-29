// The run verifier: a small Node service beside the web container (docker-compose.prod.yml). It takes runs
// the clients posted (verify = 'pending'), replays each with the game's own simulation, and writes the
// verdict straight to Postgres (DATABASE_URL). Only runs it marks 'ok' reach the leaderboard (the road_on_run
// trigger). It also runs the tuner (tuner.ts), checked every minute: when a season ends, the next one starts with numbers moved by
// the runs it has verified. And it tells phones about both (notify.ts).
import pg from 'pg';
import { SIM_VERSION } from '../sim/version';
import { changes, toBalance } from '../core/balance';
import { toTune, type Tune } from '../core/tune';
import { tellPassed, tellSeason } from './notify';
import { replay, type Submitted } from './replay';
import { propose, seasonEnd } from './tuner';

const DATABASE_URL = process.env.DATABASE_URL;
type Db = pg.Pool;
const BATCH = 10;
const IDLE_MS = 5000;
/** How often it asks if the season is over: often, since there is no season's map until the next one starts. */
const TUNE_EVERY_MS = 60 * 1000;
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
async function tuneRow(db: Db, id: number): Promise<TuneRow | null | undefined> {
  const known = tunes.get(id);
  if (known && !known.retired_at) tunes.delete(id); // may have been retired since: read it again
  else if (known) return known;
  let data: { id: number; coins: string; hp: string; hit: string; guard: string; balance: unknown; retired_at: Date | null } | undefined;
  try {
    data = (await db.query('select id, coins, hp, hit, guard, balance, retired_at from tunes where id = $1', [id])).rows[0];
  } catch {
    return undefined;
  }
  const tune = toTune(data);
  if (!tune) return null;
  const row = { ...tune, retired_at: data!.retired_at?.toISOString() ?? null };
  tunes.set(id, row);
  return row;
}

/** One look by the tuner: once the live season is over, judge it from its verified runs on these rules and start the next. */
async function tuneTick(db: Db): Promise<void> {
  const live = (await db.query('select id, coins, hp, hit, guard, balance, created_at from tunes where retired_at is null')).rows[0];
  const cur = toTune(live);
  if (!cur) return log('tuner: no live set');
  if (Date.now() < seasonEnd(live.created_at as Date).getTime()) return;
  const runs = (await db.query(`select wave, missile_worth(worth) worth from runs where tune_id = $1 and verify = 'ok' and sim = $2 limit 10000`, [cur.id, SIM_VERSION])).rows as { wave: number; worth: number | null }[];
  // how practised the season's players are: the median of their verified runs, all time
  const practice = (await db.query(`
    select coalesce(percentile_cont(0.5) within group (order by n), 0) as practice from (
      select count(*) n from runs where verify = 'ok' and user_id in (select user_id from runs where tune_id = $1 and verify = 'ok')
      group by user_id) p`, [cur.id])).rows[0]?.practice;
  const next = propose(cur, runs.map((r) => r.wave), Number(practice ?? 0), runs.flatMap((r) => (r.worth == null ? [] : [r.worth])));
  // the numbers a dev saved for the new season (/numbers); otherwise they stay
  const saved = (await db.query('select balance, saved_at::text from balance_next')).rows[0] as { balance: unknown; saved_at: string } | undefined;
  const planned = saved && toBalance(saved.balance);
  if (saved && !planned) log('tuner: the saved numbers are not valid, the old ones stay');
  const balance = planned ?? cur.balance;
  const byHand = changes(cur.balance, balance);
  const reason = (byHand.length ? `Changed by hand: ${byHand.join(', ')}. ${next.reason.replace('same numbers', 'the rest stays')}` : next.reason).slice(0, 500);
  const id = (await db.query('select advance_tune($1, $2, $3, $4, $5, $6, $7, $8) as id', [cur.id, next.coins, next.hp, next.hit, next.guard, reason, JSON.stringify(next.seen), JSON.stringify(balance)])).rows[0]?.id;
  if (id != null && planned) await db.query('delete from balance_next where saved_at = $1::timestamptz', [saved.saved_at]); // not one saved since
  log(id == null ? `tuner: set ${cur.id} was no longer live` : `tuner: season ${id} — ${reason}`);
}

/** Notifications going out: beside the replays, which don't wait for them. */
const telling = new Set<Promise<void>>();
function tell(work: Promise<void>): void {
  const p: Promise<void> = work.catch((e) => log('notifying threw:', (e as Error).message)).finally(() => telling.delete(p));
  telling.add(p);
}

async function main(): Promise<void> {
  if (!DATABASE_URL) {
    // don't crash-loop the deploy: say what's missing and wait to be configured
    log('DATABASE_URL is not set; not verifying runs');
    while (!stopping) await sleep(60_000);
    return;
  }
  const db = new pg.Pool({ connectionString: DATABASE_URL, max: 2 });
  log(`verifier up, rules ${SIM_VERSION}`);
  let tunedAt = 0;
  while (!stopping) {
    if (Date.now() - tunedAt > TUNE_EVERY_MS) {
      tunedAt = Date.now();
      await tuneTick(db).catch((e) => log('tuner threw:', (e as Error).message));
      tell(tellSeason(db));
    }
    let data: (Submitted & { id: string; tune_id: number | null; challenge_ends: Date | null })[];
    try {
      data = (await db.query(`select id::text, seed, sim, ticks, log, road, wave, tune_id, (select ends_at from challenges c where c.id = challenge_id) challenge_ends from runs where verify = 'pending' order by created_at limit $1`, [BATCH])).rows;
    } catch (e) {
      log('read failed:', (e as Error).message);
      await sleep(IDLE_MS * 3);
      continue;
    }
    if (!data.length) {
      await sleep(IDLE_MS);
      continue;
    }
    for (const row of data) {
      const tune = row.tune_id == null ? null : await tuneRow(db, row.tune_id);
      if (tune === undefined) {
        log(`run ${row.id}: tuning set ${row.tune_id} unreadable, trying later`);
        await sleep(IDLE_MS);
        break;
      }
      const started = performance.now();
      let verdict;
      try {
        if (row.tune_id != null && !tune) verdict = { verify: 'invalid' as const, reason: `unknown tuning set ${row.tune_id}` };
        else if (tune?.retired_at && Date.now() - Math.max(Date.parse(tune.retired_at), row.challenge_ends?.getTime() ?? 0) > GRACE_MS) // a challenge keeps its numbers to its end
          verdict = { verify: 'version' as const, reason: `tuning set ${tune.id} was retired ${tune.retired_at}` };
        else verdict = replay({ ...row, tune });
      } catch (e) {
        verdict = { verify: 'invalid' as const, reason: `replay threw: ${(e as Error).message}` };
      }
      const ms = Math.round(performance.now() - started);
      const reason = verdict.verify === 'ok' ? null : verdict.reason;
      let werr = '';
      try {
        // the replay's own stats take the place of the device's: achievements and totals count them (online/feats.ts)
        await db.query(`update runs set verify = $1, verify_note = $2, verified_at = now(), worth = $4, stats = coalesce($5, stats) where id = $3::bigint and verify = 'pending'`, [verdict.verify, reason, row.id, ...(verdict.verify === 'ok' ? [JSON.stringify(verdict.worth), JSON.stringify(verdict.stats)] : [null, null])]);
      } catch (e) {
        werr = (e as Error).message;
      }
      log(`run ${row.id}: ${verdict.verify} in ${ms} ms${reason ? ` (${reason})` : ''}${werr ? ` — write failed: ${werr}` : ''}`);
      if (verdict.verify === 'ok' && !werr) tell(tellPassed(db, row.id));
      if (stopping) break;
    }
  }
  await Promise.all(telling);
  await db.end();
  log('verifier stopped');
}

void main();
