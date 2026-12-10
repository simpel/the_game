// The leaderboard, fetched on the server so /leaderboard arrives filled in.
import { createServerFn } from '@tanstack/react-start';
import { currentUser } from '../auth/auth.server';
import { prisma } from '../db/prisma.server';

export interface BoardRow {
  id: string;
  display_name: string;
  best_road: number;
  rank: number;
}

/** Top 8, plus the signed-in player's own row if they are further down; null when the database can't be reached. */
export const fetchBoard = createServerFn({ method: 'GET' }).handler(async (): Promise<BoardRow[] | null> => {
  try {
    const top = await prisma.profile.findMany({ where: { bestRoad: { gt: 0 } }, orderBy: { bestRoad: 'desc' }, take: 8, select: { id: true, displayName: true, bestRoad: true } });
    const rows: BoardRow[] = top.map((r, i) => ({ id: r.id, display_name: r.displayName, best_road: r.bestRoad, rank: i + 1 }));
    const user = await currentUser();
    if (user && !rows.some((r) => r.id === user.id)) {
      const me = await prisma.profile.findUnique({ where: { id: user.id }, select: { displayName: true, bestRoad: true } });
      if (me && me.bestRoad > 0) {
        const ahead = await prisma.profile.count({ where: { bestRoad: { gt: me.bestRoad } } });
        rows.push({ id: user.id, display_name: me.displayName, best_road: me.bestRoad, rank: ahead + 1 });
      }
    }
    return rows;
  } catch (e) {
    console.error('[board]', e);
    return null;
  }
});
