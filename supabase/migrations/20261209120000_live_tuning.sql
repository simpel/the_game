-- Live tuning: a few global multipliers (core/tune.ts) the tuner in the verifier (src/server/tuner.ts) moves
-- from how verified runs went. Each set is one row; the newest unretired row is live. A run keeps the id it was
-- played under, and the verifier replays it with that row, so replays stay exact.

create table if not exists public.tunes (
  id         integer primary key,
  coins      numeric(4,2) not null check (coins between 0.5 and 2),
  hp         numeric(4,2) not null check (hp    between 0.5 and 2),
  hit        numeric(4,2) not null check (hit   between 0.5 and 2),
  -- why the tuner made this set, and what it saw in the runs on the set before
  reason     text not null default '' check (char_length(reason) <= 500),
  metrics    jsonb check (metrics is null or pg_column_size(metrics) < 2000),
  created_at timestamptz not null default now(),
  retired_at timestamptz
);
-- one live set at a time
create unique index if not exists tunes_one_live on public.tunes ((true)) where retired_at is null;

insert into public.tunes (id, coins, hp, hit, reason) values (1, 1, 1, 1, 'Starting point: the hand-tuned numbers')
on conflict (id) do nothing;

alter table public.tunes enable row level security;
revoke all on public.tunes from anon, authenticated;
grant select on public.tunes to anon, authenticated;
drop policy if exists "tunes read" on public.tunes;
create policy "tunes read" on public.tunes for select using (true);

-- the set a run was played under; null on runs from before (they replay with the first set)
alter table public.runs add column if not exists tune_id integer references public.tunes(id);
grant insert (tune_id) on public.runs to authenticated;
create index if not exists runs_tune_ok_idx on public.runs (tune_id) where verify = 'ok';

-- the tuner's one write: retire the live set and start the next, only if `from_id` is still the live one
create or replace function public.advance_tune(from_id integer, new_coins numeric, new_hp numeric, new_hit numeric, why text, seen jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare next_id integer;
begin
  update public.tunes set retired_at = now() where id = from_id and retired_at is null;
  if not found then return null; end if;
  select max(id) + 1 into next_id from public.tunes;
  insert into public.tunes (id, coins, hp, hit, reason, metrics) values (next_id, new_coins, new_hp, new_hit, why, seen);
  return next_id;
end $$;
revoke execute on function public.advance_tune(integer, numeric, numeric, numeric, text, jsonb) from public, anon, authenticated;
grant execute on function public.advance_tune(integer, numeric, numeric, numeric, text, jsonb) to service_role;

-- the public stats page (stats.html): every set with how its verified runs went; no player data
create or replace function public.tune_stats()
returns table (id integer, created_at timestamptz, retired_at timestamptz, coins numeric, hp numeric, hit numeric,
               reason text, runs bigint, median_wave double precision, p90_wave double precision, median_road double precision)
language sql stable security definer set search_path = '' as $$
  select t.id, t.created_at, t.retired_at, t.coins, t.hp, t.hit, t.reason, count(r.id),
         percentile_cont(0.5) within group (order by r.wave),
         percentile_cont(0.9) within group (order by r.wave),
         percentile_cont(0.5) within group (order by r.road)
  from public.tunes t
  left join public.runs r on r.tune_id = t.id and r.verify = 'ok'
  group by t.id
  order by t.id;
$$;

-- the wave each verified run ended on, counted, for one set (the stats page's histogram)
create or replace function public.tune_deaths(tune integer)
returns table (wave integer, runs bigint)
language sql stable security definer set search_path = '' as $$
  select r.wave, count(*) from public.runs r
  where r.tune_id = tune and r.verify = 'ok'
  group by r.wave order by r.wave;
$$;

revoke execute on function public.tune_stats() from public;
revoke execute on function public.tune_deaths(integer) from public;
grant execute on function public.tune_stats() to anon, authenticated;
grant execute on function public.tune_deaths(integer) to anon, authenticated;
