-- Each run carries an id made on the device it was played on, so posting the same run twice (a lost
-- reply, a retry after sync) is a no-op: the client upserts with ignoreDuplicates on (user_id, client_id).
-- Older rows keep a null client_id; nulls never conflict, so nothing existing is touched.
alter table public.runs add column if not exists client_id uuid;
create unique index if not exists runs_user_client_uniq on public.runs (user_id, client_id);
