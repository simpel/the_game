// What a player has done, for Game Center and Play Games (games.ts): their best road and which achievements they have
// earned. From verified runs only.
import { createServerFn } from '@tanstack/react-start';
import { currentUser } from '../auth/auth.server';
import { prisma } from '../db/prisma.server';

/** The achievements (their texts: docs/games.md). */
export type Feat = 'first' | 'road100' | 'road200' | 'wave10' | 'wave25' | 'clean10' | 'kills1000' | 'weekly';

export interface Feats {
  best: number;
  done: Feat[];
}

interface Totals {
  runs: number;
  road: number;
  wave: number;
  clean: number;
  kills: number;
  weekly: boolean;
}

const EARNED: Record<Feat, (t: Totals) => boolean> = {
  first: (t) => t.runs > 0,
  road100: (t) => t.road >= 100,
  road200: (t) => t.road >= 200,
  wave10: (t) => t.wave >= 10,
  wave25: (t) => t.wave >= 25,
  clean10: (t) => t.clean >= 10,
  kills1000: (t) => t.kills >= 1000,
  weekly: (t) => t.weekly,
};

export const myFeats = createServerFn({ method: 'GET' }).handler(async (): Promise<Feats | null> => {
  const user = await currentUser();
  if (!user) return null;
  // the verifier writes the stats it replayed; runs from before it did have the device's, where anything but a number counts as nothing
  const [t] = await prisma.$queryRaw<Totals[]>`
    select count(*)::int runs, coalesce(max(r.road), 0)::int road, coalesce(max(r.wave), 0)::int wave,
           coalesce(max(case when jsonb_typeof(r.stats->'clean') = 'number' then (r.stats->>'clean')::float8 end), 0) clean,
           coalesce(sum(case when jsonb_typeof(r.stats->'kills') = 'number' then (r.stats->>'kills')::float8 end), 0) kills,
           coalesce(bool_or(c.kind = 'weekly'), false) weekly
    from runs r left join challenges c on c.id = r.challenge_id
    where r.user_id = ${user.id} and r.verify = 'ok'`;
  return { best: t.road, done: (Object.keys(EARNED) as Feat[]).filter((f) => EARNED[f](t)) };
});
