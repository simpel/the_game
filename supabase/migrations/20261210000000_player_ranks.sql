-- Where the signed-in player stands among all players, per stat on their Stats page (online/you.ts), counted
-- over verified runs, plus an overall place: players ordered by the average of their places in every stat.
-- Returns only the caller's own ranks and the player count: no one else's numbers.
create or replace function public.my_ranks()
returns table (players bigint, overall bigint, runs bigint, avg_road bigint, best_wave bigint, kills bigint, clean bigint, longest bigint)
language sql stable security definer set search_path = '' as $$
  with per as (
    select r.user_id,
           max(r.road) as best_road,
           count(*) as runs,
           avg(r.road) as avg_road,
           max(r.wave) as best_wave,
           coalesce(sum((r.stats->>'kills')::int), 0) as kills,
           coalesce(sum((r.stats->>'clean')::int), 0) as clean,
           coalesce(max((r.stats->>'secs')::int), 0) as longest
    from public.runs r
    where r.verify = 'ok'
    group by r.user_id
  ),
  ranked as (
    select user_id,
           count(*) over () as players,
           rank() over (order by best_road desc) as best_road,
           rank() over (order by runs desc) as runs,
           rank() over (order by avg_road desc) as avg_road,
           rank() over (order by best_wave desc) as best_wave,
           rank() over (order by kills desc) as kills,
           rank() over (order by clean desc) as clean,
           rank() over (order by longest desc) as longest
    from per
  ),
  overall as (
    select *, rank() over (order by (best_road + runs + avg_road + best_wave + kills + clean + longest) asc, best_road asc) as overall
    from ranked
  )
  select players, overall, runs, avg_road, best_wave, kills, clean, longest from overall where user_id = auth.uid();
$$;
revoke execute on function public.my_ranks() from public, anon;
grant execute on function public.my_ranks() to authenticated;
