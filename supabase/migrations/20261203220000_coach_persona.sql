-- The coach the user talks to: a name and an avatar they choose. Null means the defaults (Coach, flexed arm).
alter table public.profiles add column if not exists coach_name text check (coach_name is null or char_length(coach_name) between 1 and 24);
alter table public.profiles add column if not exists coach_avatar text check (coach_avatar is null or char_length(coach_avatar) between 1 and 16);
