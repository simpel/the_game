// The leaderboard, fetched on the server so /leaderboard arrives filled in. Two boards: this season's (the best
// verified road each player has made on the season's map, the same as on /season) and
// all time (profiles.best_road, raised by the road_on_run trigger).
import { createServerFn } from '@tanstack/react-start';
import { currentUser } from '../auth/auth.server';
import { prisma } from '../db/prisma.server';
import { seasonEnd } from '../server/tuner';
import { seasonMap } from './season';

export interface BoardRow {
  id: string;
  display_name: string;
  best_road: number;
  rank: number;
}

export interface Board {
  rows: BoardRow[];
  /** The live season: its number (the tuning set's id) and when it ends. Null if there is no live set. */
  season: { id: number; ends: string } | null;
}

const TOP = 8;

/** Top 8 and the signed-in player's own row if they are further down; null when the database can't be reached. */
export const fetchBoard = createServerFn({ method: 'GET' })
  .validator((d: unknown) => ({ all: (d as { all?: unknown })?.all === true }))
  .handler(async ({ data: { all } }): Promise<Board | null> => {
    try {
      const user = await currentUser();
      const live = await prisma.tune.findFirst({ where: { retiredAt: null }, select: { id: true, createdAt: true } });
      const season = live ? { id: live.id, ends: seasonEnd(live.createdAt).toISOString() } : null;
      if (all) return { rows: await allTime(user?.id), season };
      return { rows: live ? await seasonRows(seasonMap(live.id), user?.id) : [], season };
    } catch (e) {
      console.error('[board]', e);
      return null;
    }
  });

async function allTime(me: string | undefined): Promise<BoardRow[]> {
  const top = await prisma.profile.findMany({ where: { bestRoad: { gt: 0 } }, orderBy: { bestRoad: 'desc' }, take: TOP, select: { id: true, displayName: true, bestRoad: true } });
  const rows: BoardRow[] = top.map((r, i) => ({ id: r.id, display_name: r.displayName, best_road: r.bestRoad, rank: i + 1 }));
  if (me && !rows.some((r) => r.id === me)) {
    const mine = await prisma.profile.findUnique({ where: { id: me }, select: { displayName: true, bestRoad: true } });
    if (mine && mine.bestRoad > 0) {
      const ahead = await prisma.profile.count({ where: { bestRoad: { gt: mine.bestRoad } } });
      rows.push({ id: me, display_name: mine.displayName, best_road: mine.bestRoad, rank: ahead + 1 });
    }
  }
  return rows;
}

async function seasonRows(map: string, me: string | undefined): Promise<BoardRow[]> {
  const rows = await prisma.$queryRaw<{ id: string; display_name: string; best_road: number; rank: bigint }[]>`
    with best as (
      select user_id, max(road) road from runs
      where challenge_id = ${map} and verify = 'ok' and user_id is not null and road > 0
      group by user_id),
    ranked as (
      select b.user_id id, p.display_name, b.road best_road, rank() over (order by b.road desc) rank
      from best b join profiles p on p.id = b.user_id)
    select * from ranked
    where id in (select id from ranked order by rank, display_name limit ${TOP}) or id = ${me ?? ''}
    order by rank, display_name`;
  return rows.map((r) => ({ ...r, rank: Number(r.rank) }));
}
