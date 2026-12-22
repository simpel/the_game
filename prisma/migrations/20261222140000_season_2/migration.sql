-- Season 2 starts early: upgrade prices per branch and the dearer sonic bomb changed how far a run gets, so season 1's
-- board mixed two sets of rules. Same numbers, no runs touched. Only where season 1 is live and has been played: a
-- fresh database starts on season 1 as before (prisma/seed.sql adds its own later sets).
select advance_tune(t.id, t.coins, t.hp, t.hit,
  'New season, same numbers: started early because the rules changed (each upgrade branch has its own price, and the sonic bomb costs more)', null)
from tunes t
where t.id = 1 and t.retired_at is null and exists (select from runs r where r.tune_id = t.id);
