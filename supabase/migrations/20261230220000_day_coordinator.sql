-- Day coordinator: session start times, where I work each day, a default weekly pattern, dismissed move suggestions.
alter table public.workouts add column if not exists start_time time;

create table public.work_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  mode text not null check (mode in ('wfh', 'office', 'off', 'travel')),
  work_start time,
  work_end time,
  commute_min integer not null default 0 check (commute_min between 0 and 240),
  primary key (user_id, day)
);
alter table public.work_days enable row level security;
create policy "work_days_select_own" on public.work_days for select to authenticated using ((select auth.uid()) = user_id);
create policy "work_days_insert_own" on public.work_days for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "work_days_update_own" on public.work_days for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "work_days_delete_own" on public.work_days for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.work_days from anon;
grant select, insert, update, delete on public.work_days to authenticated;

-- Default week: { "0": { mode, start, end, commute }, ... } with Monday = 0.
alter table public.profiles add column if not exists work_pattern jsonb;
alter table public.profiles add column if not exists dismissed_moves text[] not null default '{}';
