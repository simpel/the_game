-- The game's rules in the database, beyond what schema.prisma can say: value checks, the board's best road
-- (verified runs only), one live tuning set, and the SQL the server functions and the verifier call.

-- ---- checks ----
alter table profiles add constraint profiles_name_check check (char_length(btrim(display_name)) between 1 and 24);
alter table profiles add constraint profiles_best_check check (best_road >= 0);
alter table profiles add constraint profiles_role_check check (role in ('player', 'dev'));

alter table runs add constraint runs_road_check check (road between 0 and 10000);
alter table runs add constraint runs_wave_check check (wave between 1 and 1000);
alter table runs add constraint runs_stats_check check (stats is null or pg_column_size(stats) < 1000);
alter table runs add constraint runs_sim_check check (sim is null or char_length(sim) <= 32);
alter table runs add constraint runs_ticks_check check (ticks is null or ticks >= 0);
alter table runs add constraint runs_log_check check (log is null or pg_column_size(log) < 256000);
-- pending: waiting for the verifier · ok: replayed to the same road and wave · mismatch: replayed to something else
-- invalid: the game refused the log · version: other rules than the verifier's · nolog: no replay data
alter table runs add constraint runs_verify_check check (verify in ('pending', 'ok', 'mismatch', 'invalid', 'version', 'nolog'));
create index runs_pending_idx on runs (created_at) where verify = 'pending';
create index runs_tune_ok_idx on runs (tune_id) where verify = 'ok';

alter table tunes add constraint tunes_coins_check check (coins between 0.5 and 2);
alter table tunes add constraint tunes_hp_check check (hp between 0.5 and 2);
alter table tunes add constraint tunes_hit_check check (hit between 0.5 and 2);
alter table tunes add constraint tunes_reason_check check (char_length(reason) <= 500);
alter table tunes add constraint tunes_metrics_check check (metrics is null or pg_column_size(metrics) < 2000);
-- one live set at a time
create unique index tunes_one_live on tunes ((true)) where retired_at is null;

insert into tunes (id, coins, hp, hit, reason) values (1, 1, 1, 1, 'Starting point: the hand-tuned numbers');

-- ---- the board's best road: verified runs only, when they are posted or when the verifier passes them ----
create function road_on_run() returns trigger language plpgsql as $$
begin
  if new.verify = 'ok' then
    update profiles set best_road = greatest(best_road, new.road) where id = new.user_id;
  end if;
  return new;
end $$;
create trigger road_on_run after insert or update of verify on runs
  for each row execute function road_on_run();

-- ---- live tuning ----
-- the tuner's one write: retire the live set and start the next, only if `from_id` is still the live one
create function advance_tune(from_id integer, new_coins numeric, new_hp numeric, new_hit numeric, why text, seen jsonb)
returns integer language plpgsql as $$
declare next_id integer;
begin
  update tunes set retired_at = now() where id = from_id and retired_at is null;
  if not found then return null; end if;
  select max(id) + 1 into next_id from tunes;
  insert into tunes (id, coins, hp, hit, reason, metrics) values (next_id, new_coins, new_hp, new_hit, why, seen);
  return next_id;
end $$;

-- the public tuning page: every set with how its verified runs went; no player data
create function tune_stats()
returns table (id integer, created_at timestamptz, retired_at timestamptz, coins numeric, hp numeric, hit numeric,
               reason text, runs bigint, median_wave double precision, p90_wave double precision, median_road double precision)
language sql stable as $$
  select t.id, t.created_at, t.retired_at, t.coins, t.hp, t.hit, t.reason, count(r.id),
         percentile_cont(0.5) within group (order by r.wave),
         percentile_cont(0.9) within group (order by r.wave),
         percentile_cont(0.5) within group (order by r.road)
  from tunes t
  left join runs r on r.tune_id = t.id and r.verify = 'ok'
  group by t.id
  order by t.id;
$$;

-- the wave each verified run ended on, counted, for one set (the tuning page's histogram)
create function tune_deaths(tune integer)
returns table (wave integer, runs bigint)
language sql stable as $$
  select r.wave, count(*) from runs r
  where r.tune_id = tune and r.verify = 'ok'
  group by r.wave order by r.wave;
$$;

-- ---- where one player stands among all players, per stat on their Stats page (verified runs), plus an overall
-- place: players ordered by the average of their places in every stat. Only that player's ranks and the count.
create function player_ranks(uid text)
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
    where r.verify = 'ok'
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
