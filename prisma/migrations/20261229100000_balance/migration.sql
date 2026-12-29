-- The numbers of towers, enemies and upgrades as data (core/balance.ts): a set holds those that differ from the defaults.
-- They change only from one season to the next: what a dev saves (/numbers) waits in balance_next, and the tuner starts
-- the next season with it.
ALTER TABLE "tunes" ADD COLUMN "balance" JSONB NOT NULL DEFAULT '{}';
alter table tunes add constraint tunes_balance_check check (jsonb_typeof(balance) = 'object' and pg_column_size(balance) < 8000);

CREATE TABLE "balance_next" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "balance" JSONB NOT NULL,
    "saved_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "balance_next_pkey" PRIMARY KEY ("id")
);
alter table balance_next add constraint balance_next_one_check check (id = 1);
alter table balance_next add constraint balance_next_balance_check check (jsonb_typeof(balance) = 'object' and pg_column_size(balance) < 8000);

-- without new_balance (a verifier from before it) the numbers stay as they are
drop function advance_tune(integer, numeric, numeric, numeric, numeric, text, jsonb);
create function advance_tune(from_id integer, new_coins numeric, new_hp numeric, new_hit numeric, new_guard numeric, why text, seen jsonb, new_balance jsonb default null)
returns integer language plpgsql as $$
declare next_id integer; old_balance jsonb;
begin
  update tunes set retired_at = now() where id = from_id and retired_at is null returning balance into old_balance;
  if not found then return null; end if;
  select max(id) + 1 into next_id from tunes;
  insert into tunes (id, coins, hp, hit, guard, reason, metrics, balance)
  values (next_id, new_coins, new_hp, new_hit, new_guard, why, seen, coalesce(new_balance, old_balance));
  return next_id;
end $$;
