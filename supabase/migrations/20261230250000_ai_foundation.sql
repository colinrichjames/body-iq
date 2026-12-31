-- AI foundation: a per-user switch, a usage log (one row per model call), and a cache for daily/weekly summaries.
alter table public.profiles add column if not exists ai_enabled boolean not null default true;

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  feature text not null check (char_length(feature) between 1 and 40),
  model text not null check (char_length(model) between 1 and 80),
  ok boolean not null,
  status text not null default 'ok' check (char_length(status) <= 40),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  latency_ms integer not null default 0 check (latency_ms >= 0),
  created_at timestamptz not null default now()
);
create index ai_usage_user_idx on public.ai_usage (user_id, created_at desc);
alter table public.ai_usage enable row level security;
create policy "ai_usage_select_own" on public.ai_usage for select to authenticated using ((select auth.uid()) = user_id);
create policy "ai_usage_insert_own" on public.ai_usage for insert to authenticated with check ((select auth.uid()) = user_id);
revoke all on public.ai_usage from anon;
grant select, insert on public.ai_usage to authenticated;

create table public.ai_cache (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cache_key text not null check (char_length(cache_key) between 1 and 80),
  input_hash text not null check (char_length(input_hash) <= 64),
  output text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, cache_key)
);
alter table public.ai_cache enable row level security;
create policy "ai_cache_select_own" on public.ai_cache for select to authenticated using ((select auth.uid()) = user_id);
create policy "ai_cache_insert_own" on public.ai_cache for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ai_cache_update_own" on public.ai_cache for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ai_cache_delete_own" on public.ai_cache for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.ai_cache from anon;
grant select, insert, update, delete on public.ai_cache to authenticated;
