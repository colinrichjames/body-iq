-- Planned calories (profiles.calorie_target) is the one goal. These two switches go with it.
alter table public.profiles add column if not exists protein_locked boolean not null default false;
alter table public.profiles add column if not exists allow_over_plan boolean not null default false;
