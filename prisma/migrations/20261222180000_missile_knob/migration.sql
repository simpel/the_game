-- A fourth knob, `guard`: × the power of the house's missiles. The verifier measures in every replay what a coin in
-- missiles did against a coin in damage towers (`runs.worth`), and the tuner moves the knob from that.
alter table tunes add column guard numeric(4, 2) not null default 1;
alter table tunes add constraint tunes_guard_check check (guard between 0.5 and 2);
-- { missiles: { coins, damage }, towers: { coins, damage } }, written by the verifier; null on runs verified before this
alter table runs add column worth jsonb;

drop function advance_tune(integer, numeric, numeric, numeric, text, jsonb);
create function advance_tune(from_id integer, new_coins numeric, new_hp numeric, new_hit numeric, new_guard numeric, why text, seen jsonb)
returns integer language plpgsql as $$
declare next_id integer;
begin
  update tunes set retired_at = now() where id = from_id and retired_at is null;
  if not found then return null; end if;
  select max(id) + 1 into next_id from tunes;
  insert into tunes (id, coins, hp, hit, guard, reason, metrics) values (next_id, new_coins, new_hp, new_hit, new_guard, why, seen);
  return next_id;
end $$;

-- how many times a tower coin's damage a missile coin did in one run; null where too little went into missiles to
-- tell (under 6 coins, two levels) or nothing into towers
create function missile_worth(w jsonb) returns double precision language sql immutable as $$
  select case when (w->'missiles'->>'coins')::float8 >= 6 and (w->'towers'->>'coins')::float8 > 0 and (w->'towers'->>'damage')::float8 > 0
    then ((w->'missiles'->>'damage')::float8 / (w->'missiles'->>'coins')::float8)
       / ((w->'towers'->>'damage')::float8 / (w->'towers'->>'coins')::float8) end;
$$;

drop function tune_stats();
create function tune_stats()
returns table (id integer, created_at timestamptz, retired_at timestamptz, coins numeric, hp numeric, hit numeric, guard numeric,
               reason text, runs bigint, median_wave double precision, p90_wave double precision, median_road double precision,
               missile_worth double precision)
language sql stable as $$
  select t.id, t.created_at, t.retired_at, t.coins, t.hp, t.hit, t.guard, t.reason, count(r.id),
         percentile_cont(0.5) within group (order by r.wave),
         percentile_cont(0.9) within group (order by r.wave),
         percentile_cont(0.5) within group (order by r.road),
         percentile_cont(0.5) within group (order by missile_worth(r.worth))
  from tunes t
  left join runs r on r.tune_id = t.id and r.verify = 'ok'
  group by t.id
  order by t.id;
$$;
