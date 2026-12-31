-- Week meal plan: meals assigned to days, and the day each week's batch cooking happens.
create table public.planned_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  source_key text not null check (char_length(source_key) between 1 and 80),
  name text not null check (char_length(name) between 1 and 160),
  servings numeric(5, 2) not null default 1 check (servings > 0 and servings <= 50),
  prep boolean not null default false,
  created_at timestamptz not null default now()
);
create index planned_meals_user_day_idx on public.planned_meals (user_id, day);
alter table public.planned_meals enable row level security;
create policy "planned_meals_select_own" on public.planned_meals for select to authenticated using ((select auth.uid()) = user_id);
create policy "planned_meals_insert_own" on public.planned_meals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "planned_meals_update_own" on public.planned_meals for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "planned_meals_delete_own" on public.planned_meals for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.planned_meals from anon;
grant select, insert, update, delete on public.planned_meals to authenticated;

create table public.prep_plans (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  prep_day date not null,
  primary key (user_id, week_start)
);
alter table public.prep_plans enable row level security;
create policy "prep_plans_select_own" on public.prep_plans for select to authenticated using ((select auth.uid()) = user_id);
create policy "prep_plans_insert_own" on public.prep_plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "prep_plans_update_own" on public.prep_plans for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "prep_plans_delete_own" on public.prep_plans for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.prep_plans from anon;
grant select, insert, update, delete on public.prep_plans to authenticated;
