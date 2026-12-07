-- Player roles. 'dev' unlocks the in-game dev menu (spawn enemies, coins, later: simulate users).
-- Not client-writable: authenticated users only have update(display_name) on profiles.
alter table public.profiles add column if not exists role text not null default 'player';
do $$ begin
  alter table public.profiles add constraint profiles_role_check check (role in ('player','dev'));
exception when duplicate_object then null; end $$;
grant select (role) on public.profiles to anon, authenticated;

-- Promote a user (run in the SQL editor / via the Management API):
--   update public.profiles set role = 'dev' where id = '<auth user id>';
