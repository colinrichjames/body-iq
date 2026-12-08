alter table public.workouts add column if not exists share_token uuid;
create unique index if not exists workouts_share_token_idx on public.workouts (share_token) where share_token is not null;

-- Public, read-only view of one shared workout. Only the plan itself is returned: no notes, heart rate, effort or user id.
create or replace function public.get_shared_workout(p_token uuid)
returns table (title text, sport text, workout_date date, planned_duration_min integer, planned_distance_km numeric, distance_unit text, description text, structure jsonb)
language sql
security definer
set search_path = ''
stable
as $$
  select w.title, w.sport, w.workout_date, w.planned_duration_min, w.planned_distance_km, w.distance_unit, w.description, w.structure
  from public.workouts w
  where w.share_token = p_token
  limit 1;
$$;
revoke all on function public.get_shared_workout(uuid) from public;
grant execute on function public.get_shared_workout(uuid) to anon, authenticated;
