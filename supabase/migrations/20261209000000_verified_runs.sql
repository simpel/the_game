-- Verified runs: the client posts a run with its seed, rules version and action log; the verifier
-- (src/server/worker.ts, with a Supabase secret key) replays it and sets `verify`. Only 'ok' runs reach the board.
--   pending  waiting for the verifier
--   ok       replayed to the same road and wave
--   mismatch replayed, but to a different result than claimed
--   invalid  the game refused the log (or it never ended the run)
--   version  played under other rules than the verifier has (e.g. across a deploy)
--   nolog    posted without replay data (runs from before this)
--   legacy   posted before verification existed
-- Everything except 'ok' stays in the player's own history, off the board.

alter table public.runs add column if not exists seed  integer;
alter table public.runs add column if not exists sim   text check (sim is null or char_length(sim) <= 32);
alter table public.runs add column if not exists ticks integer check (ticks is null or ticks >= 0);
alter table public.runs add column if not exists log   jsonb check (log is null or pg_column_size(log) < 256000);
alter table public.runs add column if not exists verify text not null default 'legacy';
alter table public.runs alter column verify set default 'pending';
alter table public.runs add column if not exists verify_note text;
alter table public.runs add column if not exists verified_at timestamptz;
do $$ begin
  alter table public.runs add constraint runs_verify_check
    check (verify in ('pending', 'ok', 'mismatch', 'invalid', 'version', 'nolog', 'legacy'));
exception when duplicate_object then null; end $$;
create index if not exists runs_pending_idx on public.runs (created_at) where verify = 'pending';

-- the client may only write the run itself, never its verdict
revoke insert on public.runs from authenticated;
grant insert (client_id, road, wave, created_at, stats, seed, sim, ticks, log) on public.runs to authenticated;

-- the board's best road counts verified runs only, when they are posted or when the verifier passes them
create or replace function public.road_on_run()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.verify = 'ok' then
    insert into public.profiles (id, best_road) values (new.user_id, new.road)
    on conflict (id) do update set best_road = greatest(public.profiles.best_road, excluded.best_road);
  end if;
  return new;
end $$;
drop trigger if exists road_on_run on public.runs;
create trigger road_on_run after insert or update of verify on public.runs
  for each row execute function public.road_on_run();

-- from now on the board shows verified roads only: unverified bests come off it
update public.profiles p set best_road = coalesce(
  (select max(r.road) from public.runs r where r.user_id = p.id and r.verify = 'ok'), 0);
