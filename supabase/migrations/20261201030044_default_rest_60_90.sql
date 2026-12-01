-- The standard rest is now 60 s between sets and 90 s between exercises. Upcoming generated strength sessions pinned
-- their own 75 or 90 s rest, which overrode that, so drop the pin and let the standard apply. Sessions already in
-- progress, finished, or edited by hand (not generated) are left alone.
update public.workouts
set structure = structure - 'rest_sec'
where generated = true
  and status = 'planned'
  and (structure->>'rest_sec') in ('75', '90');
