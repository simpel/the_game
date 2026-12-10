-- Local seed (`pnpm db:start`, `pnpm db:reset`; prisma/seed.mjs). Never runs in production. A believable two weeks
-- of play: 24 players, six tuning sets with the tuner's story (too hard at first → more coins, softer enemies →
-- softer house hits), and verified runs on each, so the leaderboard, the stats sheet and /balance all have something
-- to show. Runs have no replay logs: they are marked 'ok' directly.

select setseed(0.42); -- the same data on every reset

-- players: player<n>@example.test. The dev floater signs in as them (no email needed, dev only); your own email
-- works too: the sign-in email is printed to the dev server's console.
insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
select '00000000-0000-4000-8000-' || lpad(i::text, 12, '0'), '', 'player' || i || '@example.test', true,
       now() - interval '20 days', now()
from generate_series(1, 24) i;

insert into profiles (id, display_name, created_at)
select '00000000-0000-4000-8000-' || lpad(i::text, 12, '0'), name, now() - interval '20 days'
from unnest(array['Asphalt Annie','Kurvan','Lina','Mopedgänget','Tarmac Tom','Ebba','Rondellen','Grus',
                  'Oskar','Vägverket','Maja','Slingan','Hugo','Pothole Pete','Signe','Bromsen',
                  'Elsa','Asfalt','Viktor','Dikeskörning','Alva','Milstolpen','Nils','Rattfylla']) with ordinality as t(name, i);
-- player 1 is a dev (role 'dev': the dev floater, as on the online board)
update profiles set role = 'dev' where id = '00000000-0000-4000-8000-000000000001';

-- the tuning history: set 1 comes from the migration; the tuner made the rest
update tunes set created_at = now() - interval '14 days', retired_at = now() - interval '12 days',
  reason = 'Starting point: the hand-tuned numbers' where id = 1;
insert into tunes (id, coins, hp, hit, reason, created_at, retired_at) values
  (2, 1.03, 0.97, 0.95, 'typical run ended at wave 8.6 (target 12–15): coins +3%, enemy health -3%; best tenth reached wave 15.2 (target 25–35): house hits -5%', now() - interval '12 days', now() - interval '10 days'),
  (3, 1.06, 0.94, 0.90, 'typical run ended at wave 9.8 (target 12–15): coins +3%, enemy health -3%; best tenth reached wave 18.4 (target 25–35): house hits -5%', now() - interval '10 days', now() - interval '7 days'),
  (4, 1.08, 0.92, 0.86, 'typical run ended at wave 10.9 (target 12–15): coins +1%, enemy health -1%; best tenth reached wave 21.7 (target 25–35): house hits -2%', now() - interval '7 days', now() - interval '4 days'),
  (5, 1.08, 0.92, 0.82, 'best tenth reached wave 23.6 (target 25–35): house hits -4%', now() - interval '4 days', now() - interval '1 day'),
  (6, 1.08, 0.92, 0.80, 'best tenth reached wave 24.4 (target 25–35): house hits -1%', now() - interval '1 day', null);

-- verified runs: waves spread around each set's typical run (log-normal), road ≈ what those waves grow
with plan(tune, n, median, spread) as (values
  (1, 60, 8.5, 0.42), (2, 55, 9.7, 0.43), (3, 70, 10.9, 0.44), (4, 80, 12.4, 0.45), (5, 65, 12.9, 0.46), (6, 22, 13.2, 0.46)),
draws as (
  select p.tune, t.created_at, coalesce(t.retired_at, now()) as ended, p.median, p.spread,
         random() u1, random() u2, random() u3, random() u4
  from plan p join tunes t on t.id = p.tune, generate_series(1, p.n)
),
runs as (
  select tune, created_at + (ended - created_at) * u3 as at,
         greatest(1, round(median * exp(spread * sqrt(-2 * ln(greatest(u1, 1e-9))) * cos(2 * pi() * u2))))::int as wave, u4
  from draws
)
insert into runs (user_id, client_id, road, wave, created_at, stats, seed, sim, ticks, verify, verified_at, tune_id)
select '00000000-0000-4000-8000-' || lpad((1 + floor(u4 * 24))::int::text, 12, '0'), gen_random_uuid(),
       least(10000, 12 + wave * 5 + floor(u4 * 6)::int), wave, at,
       jsonb_build_object('kills', wave * 14, 'placed', jsonb_build_object('gun', 2 + wave / 3, 'frost', wave / 6), 'clean', wave / 3, 'secs', wave * 48),
       (1 + floor(random() * 2000000000))::int, 'seed', wave * 48 * 60, 'ok', at + interval '5 seconds', tune
from runs;

-- what the tuner saw on each set before it replaced it
update tunes t set metrics = (
  select jsonb_build_object('runs', count(*),
                            'median', percentile_cont(0.5) within group (order by r.wave),
                            'p90', percentile_cont(0.9) within group (order by r.wave))
  from runs r where r.tune_id = t.id)
where t.retired_at is not null;
