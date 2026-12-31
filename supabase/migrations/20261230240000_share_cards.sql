-- Shareable day and week cards. The link holds a snapshot built with the privacy switches already applied,
-- so the public function can only ever return what the owner chose to share. Deleting the row revokes the link.
create table public.shares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  kind text not null check (kind in ('day', 'week')),
  anchor date not null,
  options jsonb not null default '{}'::jsonb,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shares_user_idx on public.shares (user_id, created_at desc);
alter table public.shares enable row level security;
create policy "shares_select_own" on public.shares for select to authenticated using ((select auth.uid()) = user_id);
create policy "shares_insert_own" on public.shares for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "shares_update_own" on public.shares for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "shares_delete_own" on public.shares for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.shares from anon;
grant select, insert, update, delete on public.shares to authenticated;

create or replace function public.get_shared_card(p_token uuid)
returns table (snapshot jsonb)
language sql
security definer
set search_path = ''
stable
as $$
  select s.snapshot from public.shares s where s.token = p_token limit 1;
$$;
revoke all on function public.get_shared_card(uuid) from public;
grant execute on function public.get_shared_card(uuid) to anon, authenticated;
