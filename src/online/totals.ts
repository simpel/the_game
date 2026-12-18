// Everyone's verified runs added up, for the About page. Only 'ok' runs count, as on the board.
import { createServerFn } from '@tanstack/react-start';
import { prisma } from '../db/prisma.server';

export interface Totals {
  games: number;
  players: number;
  road: number;
  waves: number;
  kills: number;
  towers: number;
  hours: number;
}

type Raw = { [K in keyof Totals]: bigint | number | null };

export const fetchTotals = createServerFn({ method: 'GET' }).handler(async (): Promise<Totals | null> => {
  try {
    const [r] = await prisma.$queryRaw<Raw[]>`
      with ok as (select * from runs where verify = 'ok')
      select count(*) games,
             count(distinct user_id) players,
             coalesce(sum(road), 0) road,
             coalesce(sum(wave), 0) waves,
             coalesce(sum((stats->>'kills')::bigint), 0) kills,
             round(coalesce(sum((stats->>'secs')::numeric), 0) / 3600) hours,
             (select coalesce(sum(v::bigint), 0) from ok, jsonb_each_text(ok.stats->'placed') e(k, v)) towers
      from ok`;
    return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v ?? 0)])) as unknown as Totals;
  } catch (e) {
    console.error('[totals]', e);
    return null;
  }
});
