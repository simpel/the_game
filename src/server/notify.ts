// What players' phones are told (the verifier's side, worker.ts): a new season, in the daytime where they are, and
// that someone beat their road in a challenge. Only what they switched on (online/devices.ts).
import type pg from 'pg';
import { send, sendsTo, type Mail, type Message, type Phone } from './push';

/** A new season is told between these hours, where the phone is. */
const DAY_FROM = 9;
const DAY_TO = 20;
/** Later into the season than this, it is no news. */
const NEWS_DAYS = 2;
const BATCH = 200;

async function deliver(db: pg.Pool, mail: Mail[]): Promise<void> {
  const gone = await send(mail);
  if (gone.length) await db.query('delete from devices where token = any($1)', [gone]);
}

const hourIn = (tz: string): number => {
  try {
    return Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format());
  } catch {
    return new Date().getUTCHours();
  }
};

/** Called every minute: tells the phones where it is day by now. Each is told once per season. */
export async function tellSeason(db: pg.Pool): Promise<void> {
  if (!sendsTo.length) return;
  const live = (await db.query(`select id from tunes where retired_at is null and created_at > now() - make_interval(days => $1)`, [NEWS_DAYS])).rows[0] as { id: number } | undefined;
  if (!live) return;
  const zones = (await db.query('select distinct tz from devices where season and season_told < $1 and platform = any($2)', [live.id, sendsTo])).rows as { tz: string }[];
  const awake = zones.map((z) => z.tz).filter((tz) => hourIn(tz) >= DAY_FROM && hourIn(tz) < DAY_TO);
  if (!awake.length) return;
  for (;;) {
    // marked before it is sent: a crash in between costs one message, not a second one
    const phones = (await db.query(`
      update devices set season_told = $1 where token in (
        select token from devices where season and season_told < $1 and platform = any($2) and tz = any($3) limit $4 for update skip locked)
      returning token, platform`, [live.id, sendsTo, awake, BATCH])).rows as Phone[];
    if (!phones.length) return;
    const m: Message = { topic: 'season', title: 'New weekly challenge', body: 'A new map, the same for everyone. Hold the longest road by Sunday.', path: '/weekly', tag: 'season' };
    await deliver(db, phones.map((d) => ({ ...d, m })));
  }
}

/**
 * A run was verified: tells the players it went past in its challenge. Once each until they play there again, however
 * many go past them. A name they reported stays out of it.
 */
export async function tellPassed(db: pg.Pool, runId: string): Promise<void> {
  if (!sendsTo.length) return;
  const rows = (await db.query(`
    with r as (
      select r.user_id, r.road, r.challenge_id, c.kind, p.display_name,
             (select coalesce(max(o.road), -1) from runs o where o.challenge_id = r.challenge_id and o.user_id = r.user_id and o.verify = 'ok' and o.id <> r.id) before
      from runs r join profiles p on p.id = r.user_id join challenges c on c.id = r.challenge_id
      where r.id = $1::bigint and r.verify = 'ok' and c.ends_at > now()),
    others as (
      select o.user_id, max(o.road) road, max(o.verified_at) played
      from runs o join r on o.challenge_id = r.challenge_id and o.user_id <> r.user_id
      where o.verify = 'ok' group by o.user_id),
    told as (
      insert into passed_told (user_id, challenge_id)
      select o.user_id, r.challenge_id from others o cross join r
      where o.road < r.road and o.road >= r.before
        and exists (select 1 from devices d where d.user_id = o.user_id and d.passed and d.platform = any($2))
      on conflict (user_id, challenge_id) do update set at = now()
        where passed_told.at < (select max(verified_at) from runs where user_id = excluded.user_id and challenge_id = excluded.challenge_id and verify = 'ok')
      returning user_id)
    select d.token, d.platform, o.road mine, r.road, r.kind, r.challenge_id,
           case when exists (select 1 from name_reports n where n.profile_id = r.user_id and n.reported_by = d.user_id) then null else r.display_name end as by
    from told join others o using (user_id) join devices d on d.user_id = told.user_id and d.passed and d.platform = any($2) cross join r`,
  [runId, sendsTo])).rows as (Phone & { mine: number; road: number; kind: string; challenge_id: string; by: string | null })[];
  await deliver(db, rows.map((d) => {
    const week = d.kind === 'weekly';
    const m: Message = {
      topic: 'passed', title: `${d.by ?? 'Someone'} beat your road`, body: `Theirs is ${d.road}, yours ${d.mine}. ${week ? 'The week isn’t over yet.' : 'The map is still open.'}`,
      path: week ? '/weekly' : `/c/${d.challenge_id}`, tag: `passed-${d.challenge_id}`,
    };
    return { token: d.token, platform: d.platform, m };
  }));
}
