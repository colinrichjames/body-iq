-- Template layer: which half of the day a session sits in, why it was chosen, and how the athlete rated it.
alter table public.workouts add column if not exists slot text check (slot in ('am', 'pm'));
alter table public.workouts add column if not exists purpose text;
alter table public.workouts add column if not exists effort text check (effort in ('easy', 'right', 'hard'));
