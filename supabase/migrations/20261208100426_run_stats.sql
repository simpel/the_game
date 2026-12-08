-- Per-run stats for the account's "You" view: kills, towers placed by type, clean waves, seconds survived.
-- Free-form json written by the client; capped so it can't be used as storage.
alter table public.runs add column if not exists stats jsonb
  check (stats is null or pg_column_size(stats) < 1000);
