-- Road: profiles + runs. Leaderboard = profiles ordered by best_road.

create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default ('Driver ' || substr(md5(random()::text), 1, 4))
                 check (char_length(btrim(display_name)) between 1 and 24),
  best_road    integer not null default 0 check (best_road >= 0),
  created_at   timestamptz not null default now()
);
create index if not exists profiles_best_road_idx on public.profiles (best_road desc);

create table if not exists public.runs (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  road       integer not null check (road between 0 and 10000),
  wave       integer not null check (wave between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists runs_user_idx on public.runs (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.runs     enable row level security;

-- start from nothing; grant only what the client needs
revoke all on public.profiles, public.runs from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant select, insert on public.runs to authenticated;

-- profiles: everyone reads; a user may create their own row (best_road 0) and rename it.
drop policy if exists "profiles read"   on public.profiles;
drop policy if exists "profiles insert" on public.profiles;
drop policy if exists "profiles update" on public.profiles;
create policy "profiles read"   on public.profiles for select using (true);
create policy "profiles insert" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()) and best_road = 0);
create policy "profiles update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- best_road is only written by the trigger below
grant insert (id, display_name) on public.profiles to authenticated;
grant update (display_name)     on public.profiles to authenticated;

-- runs: a user inserts and reads only their own
drop policy if exists "runs insert" on public.runs;
drop policy if exists "runs read"   on public.runs;
create policy "runs insert" on public.runs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "runs read"   on public.runs for select to authenticated
  using (user_id = (select auth.uid()));

-- keep profiles.best_road in sync with runs
create or replace function public.road_on_run()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, best_road) values (new.user_id, new.road)
  on conflict (id) do update set best_road = greatest(public.profiles.best_road, excluded.best_road);
  return new;
end $$;
drop trigger if exists road_on_run on public.runs;
create trigger road_on_run after insert on public.runs
  for each row execute function public.road_on_run();

-- profile row for every new user
create or replace function public.road_on_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists road_on_signup on auth.users;
create trigger road_on_signup after insert on auth.users
  for each row execute function public.road_on_signup();

-- backfill existing users
insert into public.profiles (id) select id from auth.users on conflict do nothing;
