-- One master Season Plan per user. Generated sessions point at it; races no longer own plans.
create table public.season_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'superseded')),
  prefs jsonb not null default '{}'::jsonb,
  timeline jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index season_plans_user_idx on public.season_plans (user_id, created_at desc);
alter table public.season_plans enable row level security;
create policy "season_plans_select_own" on public.season_plans for select to authenticated using ((select auth.uid()) = user_id);
create policy "season_plans_insert_own" on public.season_plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "season_plans_update_own" on public.season_plans for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "season_plans_delete_own" on public.season_plans for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.workouts add column if not exists season_plan_id uuid references public.season_plans (id) on delete set null;
create index if not exists workouts_season_plan_idx on public.workouts (season_plan_id);

-- Full plan preferences (days, rest days, pool days, hours, emphasis, deload, missed and rebuild behaviour).
alter table public.profiles add column if not exists plan_prefs jsonb;

alter table public.trash drop constraint if exists trash_kind_check;
alter table public.trash add constraint trash_kind_check check (kind in ('workout', 'scan', 'race', 'benchmark', 'food_entry', 'plan_sessions', 'season_plan'));
