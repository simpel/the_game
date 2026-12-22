-- The next season starts early with weaker missiles: a coin in them did several times a tower coin's damage, and the
-- tuner would need a season of runs on the new rules to see it. The other numbers stay, no runs touched. Only where a
-- later season than the first is live: a fresh database starts on season 1 as before (prisma/seed.sql adds its own sets).
select advance_tune(t.id, t.coins, t.hp, t.hit, 0.6,
  'New season, started early: missiles did far more damage per coin than towers, so missile power -40%; the other numbers stay', null)
from tunes t
where t.id >= 2 and t.retired_at is null;
