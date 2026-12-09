-- Local seed (supabase/config.toml [db.seed]; loaded by `supabase start` and `pnpm db:reset`). Never runs in
-- production. A believable two weeks of play: 24 players, six tuning sets with the tuner's story (too hard at
-- first → more coins, softer enemies → softer house hits), and verified runs on each, so the leaderboard, the
-- profile sheet and /tuning all have something to show. Runs have no replay logs: they are marked 'ok' directly.

select setseed(0.42); -- the same data on every reset

-- players: player<n>@example.test, local password 'road-local' (the dev floater signs in as them; ui/devMenu.ts).
-- Your own email works too, through the magic link: emails land in Mailpit, :55324.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid,
       'authenticated', 'authenticated', 'player' || i || '@example.test',
       extensions.crypt('road-local', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', '{}', now() - interval '20 days', now(), '', '', '', ''
from generate_series(1, 24) i;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u where u.email like '%@example.test';

-- the signup trigger made their profiles; give them names
update public.profiles p set display_name = n.name
from (select ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid id, name
      from unnest(array['Asphalt Annie','Kurvan','Lina','Mopedgänget','Tarmac Tom','Ebba','Rondellen','Grus',
                        'Oskar','Vägverket','Maja','Slingan','Hugo','Pothole Pete','Signe','Bromsen',
                        'Elsa','Asfalt','Viktor','Dikeskörning','Alva','Milstolpen','Nils','Rattfylla']) with ordinality as t(name, i)) n
where p.id = n.id;
-- player 1 is a dev (role 'dev': the dev floater, as on the online board)
update public.profiles set role = 'dev' where id = '00000000-0000-4000-8000-000000000001';

-- the tuning history: set 1 comes from the migration; the tuner made the rest
update public.tunes set created_at = now() - interval '14 days', retired_at = now() - interval '12 days',
  reason = 'Starting point: the hand-tuned numbers' where id = 1;
insert into public.tunes (id, coins, hp, hit, reason, created_at, retired_at) values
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
  from plan p join public.tunes t on t.id = p.tune, generate_series(1, p.n)
),
runs as (
  select tune, created_at + (ended - created_at) * u3 as at,
         greatest(1, round(median * exp(spread * sqrt(-2 * ln(greatest(u1, 1e-9))) * cos(2 * pi() * u2))))::int as wave, u4
  from draws
)
insert into public.runs (user_id, client_id, road, wave, created_at, stats, seed, sim, ticks, verify, verified_at, tune_id)
select ('00000000-0000-4000-8000-' || lpad((1 + floor(u4 * 24))::int::text, 12, '0'))::uuid, gen_random_uuid(),
       least(10000, 12 + wave * 5 + floor(u4 * 6)::int), wave, at,
       jsonb_build_object('kills', wave * 14, 'placed', jsonb_build_object('gun', 2 + wave / 3, 'frost', wave / 6), 'clean', wave / 3, 'secs', wave * 48),
       (1 + floor(random() * 2000000000))::int, 'seed', wave * 48 * 60, 'ok', at + interval '5 seconds', tune
from runs;

-- what the tuner saw on each set before it replaced it
update public.tunes t set metrics = (
  select jsonb_build_object('runs', count(*),
                            'median', percentile_cont(0.5) within group (order by r.wave),
                            'p90', percentile_cont(0.9) within group (order by r.wave))
  from public.runs r where r.tune_id = t.id)
where t.retired_at is not null;
