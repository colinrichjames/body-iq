-- The chat coach is a beta feature, off until the user turns it on in Profile.
alter table public.profiles add column if not exists beta_coach boolean not null default false;
