-- Guests' runs are stored too: user_id is null until the player signs in and the account claims them
-- (postRuns). A run's client id, made on the device, is now unique on its own.
ALTER TABLE "runs" ALTER COLUMN "user_id" DROP NOT NULL;
DROP INDEX "runs_user_id_client_id_key";
CREATE UNIQUE INDEX "runs_client_id_key" ON "runs"("client_id");

-- a claimed run that is already verified raises the account's best road too
drop trigger road_on_run on runs;
create trigger road_on_run after insert or update of verify, user_id on runs
  for each row execute function road_on_run();

-- players only: guests' runs are left out of everyone's places
create or replace function player_ranks(uid text)
returns table (players bigint, overall bigint, runs bigint, avg_road bigint, best_wave bigint, kills bigint, clean bigint, longest bigint)
language sql stable as $$
  with per as (
    select r.user_id,
           max(r.road) as best_road,
           count(*) as runs,
           avg(r.road) as avg_road,
           max(r.wave) as best_wave,
           coalesce(sum((r.stats->>'kills')::int), 0) as kills,
           coalesce(sum((r.stats->>'clean')::int), 0) as clean,
           coalesce(max((r.stats->>'secs')::int), 0) as longest
    from runs r
    where r.verify = 'ok' and r.user_id is not null
    group by r.user_id
  ),
  ranked as (
    select user_id,
           count(*) over () as players,
           rank() over (order by best_road desc) as best_road,
           rank() over (order by runs desc) as runs,
           rank() over (order by avg_road desc) as avg_road,
           rank() over (order by best_wave desc) as best_wave,
           rank() over (order by kills desc) as kills,
           rank() over (order by clean desc) as clean,
           rank() over (order by longest desc) as longest
    from per
  ),
  overall as (
    select *, rank() over (order by (best_road + runs + avg_road + best_wave + kills + clean + longest) asc, best_road asc) as overall
    from ranked
  )
  select players, overall, runs, avg_road, best_wave, kills, clean, longest from overall where user_id = uid;
$$;
