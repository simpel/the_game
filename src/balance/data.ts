// The tuning page's data, read on the server (tune_stats, tune_deaths: prisma/migrations/…_game_rules), and the verifier queue (display names only, as on the board).
import { createServerFn } from '@tanstack/react-start';
import { prisma } from '../db/prisma.server';

export interface SetRow {
  id: number;
  created_at: string;
  retired_at: string | null;
  coins: number;
  hp: number;
  hit: number;
  reason: string;
  runs: number;
  median_wave: number | null;
  p90_wave: number | null;
  median_road: number | null;
}

export interface TuningData {
  sets: SetRow[];
  /** The set the histogram shows: the live one, or the newest with runs if it has none yet. */
  shown: number | null;
  deaths: { wave: number; runs: number }[];
  at: string;
}

type Raw = Omit<SetRow, 'created_at' | 'retired_at' | 'runs' | 'coins' | 'hp' | 'hit'> & {
  created_at: Date;
  retired_at: Date | null;
  runs: bigint;
  coins: unknown;
  hp: unknown;
  hit: unknown;
};

export const fetchTuning = createServerFn({ method: 'GET' }).handler(async (): Promise<TuningData | null> => {
  try {
    const raw = await prisma.$queryRaw<Raw[]>`select * from tune_stats()`;
    if (!raw.length) return null;
    const sets: SetRow[] = raw.map((s) => ({
      ...s,
      created_at: s.created_at.toISOString(),
      retired_at: s.retired_at?.toISOString() ?? null,
      coins: Number(s.coins),
      hp: Number(s.hp),
      hit: Number(s.hit),
      runs: Number(s.runs),
    }));
    const live = sets.find((s) => !s.retired_at) ?? sets[sets.length - 1];
    const shown = live.runs ? live : ([...sets].reverse().find((s) => s.runs) ?? live);
    const deaths = await prisma.$queryRaw<{ wave: number; runs: bigint }[]>`select * from tune_deaths(${shown.id}::integer)`;
    return { sets, shown: shown.id, deaths: deaths.map((r) => ({ wave: Number(r.wave), runs: Number(r.runs) })), at: new Date().toISOString() };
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
  /** Runs the verifier hasn't replayed yet, newest first (at most 50). */
  waiting: { id: string; name: string; road: number; wave: number; at: string }[];
}

export const fetchQueue = createServerFn({ method: 'GET' }).handler(async (): Promise<QueueData | null> => {
  try {
    const [c] = await prisma.$queryRaw<{ total: bigint; ok: bigint; pending: bigint }[]>`
      select count(*) total, count(*) filter (where verify = 'ok') ok, count(*) filter (where verify = 'pending') pending from runs`;
    const rows = await prisma.$queryRaw<{ id: bigint; name: string; road: number; wave: number; at: Date }[]>`
      select r.id, coalesce(p.display_name, 'Guest') name, r.road, r.wave, r.created_at at
      from runs r left join profiles p on p.id = r.user_id
      where r.verify = 'pending' order by r.created_at desc limit 50`;
    const total = Number(c.total), ok = Number(c.ok), pending = Number(c.pending);
    return {
      total, ok, pending, rejected: total - ok - pending,
      waiting: rows.map((r) => ({ id: String(r.id), name: r.name, road: r.road, wave: r.wave, at: r.at.toISOString() })),
    };
  } catch (e) {
    console.error('[tuning queue]', e);
    return null;
  }
});
