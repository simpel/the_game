// The tuning page's data, read on the server (tune_stats, tune_deaths: prisma/migrations/…_game_rules, plus per-set averages from runs.stats), and the verifier's counts.
import { createServerFn } from '@tanstack/react-start';
import { prisma } from '../db/prisma.server';
import { target, type Target } from '../server/tuner';

export interface SetRow {
  id: number;
  created_at: string;
  retired_at: string | null;
  coins: number;
  hp: number;
  hit: number;
  guard: number;
  reason: string;
  runs: number;
  median_wave: number | null;
  p90_wave: number | null;
  median_road: number | null;
  /** What a coin in missiles did against a coin in damage towers (median of runs with missiles); null if unmeasured. */
  missile_worth: number | null;
  /** Averages per verified run under the set (from runs.stats); null with no runs. */
  kills: number | null;
  minutes: number | null;
  /** Towers placed per run, by type (the free starting Dot isn't counted). */
  placed: Record<string, number>;
  /** Player actions per run, averaged over the season's verified runs that kept their replay log: `house:<branch>`
   *  (walls, guard, field, heli) and `house:health`, `tower:<branch>` and `tower:repair`, `h` helicopter flights,
   *  `b` sonic bombs, `w` waves sent early, `s` sells, `m` moves. Null with no logged runs. */
  actions: Record<string, number> | null;
  /** The target the season was judged against when it ended (kept on the next set's metrics); for the live season,
   *  where it stands now from its players' practice. Seasons from before targets moved had the starting target. */
  target: Target;
}

export interface TuningData {
  sets: SetRow[];
  /** The set the histogram shows: the live one, or the newest with runs if it has none yet. */
  shown: number | null;
  deaths: { wave: number; runs: number }[];
  /** The live season's players' practice (median verified runs each, all time). */
  practice: number;
  at: string;
}

type Raw = Omit<SetRow, 'created_at' | 'retired_at' | 'runs' | 'coins' | 'hp' | 'hit' | 'guard' | 'kills' | 'minutes' | 'placed' | 'target' | 'actions'> & {
  created_at: Date;
  retired_at: Date | null;
  runs: bigint;
  coins: unknown;
  hp: unknown;
  hit: unknown;
  guard: unknown;
};

export const fetchTuning = createServerFn({ method: 'GET' }).handler(async (): Promise<TuningData | null> => {
  try {
    const raw = await prisma.$queryRaw<Raw[]>`select * from tune_stats()`;
    if (!raw.length) return null;
    const avg = await prisma.$queryRaw<{ tune_id: number; kills: unknown; secs: unknown }[]>`
      select tune_id, avg((stats->>'kills')::numeric) kills, avg((stats->>'secs')::numeric) secs
      from runs where verify = 'ok' and tune_id is not null and stats is not null group by tune_id`;
    const placed = await prisma.$queryRaw<{ tune_id: number; type: string; n: unknown }[]>`
      select r.tune_id, e.type, sum(e.n::numeric) n
      from runs r, jsonb_each_text(r.stats->'placed') e(type, n)
      where r.verify = 'ok' and r.tune_id is not null group by r.tune_id, e.type`;
    const byTune = new Map(avg.map((a) => [a.tune_id, a]));
    // what players did, from the replay logs ([tick, code, ...args]; the house is the cell 0,0)
    const acts = await prisma.$queryRaw<{ tune_id: number; key: string; n: bigint }[]>`
      select r.tune_id,
             case when a->>1 in ('u', 'r') then
                    (case when (a->>2)::int = 0 and (a->>3)::int = 0 then 'house:' else 'tower:' end) ||
                    (case when a->>1 = 'u' then a->>4 when (a->>2)::int = 0 and (a->>3)::int = 0 then 'health' else 'repair' end)
                  else a->>1 end key,
             count(*) n
      from runs r, jsonb_array_elements(r.log) a
      where r.verify = 'ok' and r.tune_id is not null and jsonb_typeof(r.log) = 'array' and a->>1 in ('u', 'r', 'h', 'b', 'w', 's', 'm')
      group by 1, 2`;
    const logged = new Map(
      (await prisma.$queryRaw<{ tune_id: number; n: bigint }[]>`
        select tune_id, count(*) n from runs where verify = 'ok' and tune_id is not null and jsonb_typeof(log) = 'array' group by tune_id`).map((r) => [r.tune_id, Number(r.n)]),
    );
    const metrics = await prisma.tune.findMany({ select: { id: true, metrics: true } });
    const judged = new Map(metrics.map((m) => [m.id, (m.metrics as { target?: Target } | null)?.target ?? null]));
    const liveId = raw.find((s) => !s.retired_at)?.id;
    // the live season's players' practice: the median of their verified runs, all time (as the tuner reads it)
    const [p] = liveId == null ? [] : await prisma.$queryRaw<{ practice: unknown }[]>`
      select coalesce(percentile_cont(0.5) within group (order by n), 0) practice from (
        select count(*) n from runs where verify = 'ok' and user_id in (select user_id from runs where tune_id = ${liveId}::integer and verify = 'ok')
        group by user_id) x`;
    const sets: SetRow[] = raw.map((s) => ({
      ...s,
      created_at: s.created_at.toISOString(),
      retired_at: s.retired_at?.toISOString() ?? null,
      coins: Number(s.coins),
      hp: Number(s.hp),
      hit: Number(s.hit),
      guard: Number(s.guard),
      runs: Number(s.runs),
      kills: byTune.has(s.id) ? Number(byTune.get(s.id)!.kills) : null,
      minutes: byTune.has(s.id) ? Number(byTune.get(s.id)!.secs) / 60 : null,
      target: s.id === liveId ? target(Number(p?.practice ?? 0)) : (judged.get(s.id + 1) ?? target(0)),
      actions: logged.get(s.id)
        ? Object.fromEntries(acts.filter((a) => a.tune_id === s.id).map((a) => [a.key, Number(a.n) / logged.get(s.id)!]))
        : null,
      placed: Object.fromEntries(
        placed.filter((p) => p.tune_id === s.id && Number(s.runs)).map((p) => [p.type, Number(p.n) / Number(s.runs)]),
      ),
    }));
    const live = sets.find((s) => !s.retired_at) ?? sets[sets.length - 1];
    const shown = live.runs ? live : ([...sets].reverse().find((s) => s.runs) ?? live);
    const deaths = await prisma.$queryRaw<{ wave: number; runs: bigint }[]>`select * from tune_deaths(${shown.id}::integer)`;
    return { sets, practice: Number(p?.practice ?? 0), shown: shown.id, deaths: deaths.map((r) => ({ wave: Number(r.wave), runs: Number(r.runs) })), at: new Date().toISOString() };
  } catch (e) {
    console.error('[tuning]', e);
    return null;
  }
});

export interface QueueData {
  /** Every run ever posted, and how the verifier judged them. */
  total: number;
  ok: number;
  pending: number;
  rejected: number;
}

export const fetchQueue = createServerFn({ method: 'GET' }).handler(async (): Promise<QueueData | null> => {
  try {
    const [c] = await prisma.$queryRaw<{ total: bigint; ok: bigint; pending: bigint }[]>`
      select count(*) total, count(*) filter (where verify = 'ok') ok, count(*) filter (where verify = 'pending') pending from runs`;
    const total = Number(c.total), ok = Number(c.ok), pending = Number(c.pending);
    return {
      total, ok, pending, rejected: total - ok - pending };
  } catch (e) {
    console.error('[tuning queue]', e);
    return null;
  }
});
