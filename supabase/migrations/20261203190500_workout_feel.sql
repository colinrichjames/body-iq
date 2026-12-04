-- How the whole session felt, 1 (awful) to 5 (great), chosen on the recap screen after a workout.
alter table public.workouts add column if not exists feel smallint check (feel is null or feel between 1 and 5);
