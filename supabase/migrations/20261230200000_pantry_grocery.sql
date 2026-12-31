-- Pantry: food on hand (fridge / pantry / freezer). Macros are per serving; qty counts servings.
create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  brand text check (brand is null or char_length(brand) <= 120),
  location text not null default 'pantry' check (location in ('fridge', 'pantry', 'freezer')),
  qty numeric(7, 2) not null default 1 check (qty >= 0 and qty <= 9999),
  status text not null default 'in_stock' check (status in ('in_stock', 'low', 'out')),
  use_by date,
  staple boolean not null default false,
  section text not null default 'other' check (section in ('produce', 'meat', 'dairy', 'pantry', 'frozen', 'other')),
  serving_label text check (serving_label is null or char_length(serving_label) <= 60),
  calories numeric(7, 1) check (calories is null or calories >= 0),
  protein_g numeric(6, 1) check (protein_g is null or protein_g >= 0),
  carbs_g numeric(6, 1) check (carbs_g is null or carbs_g >= 0),
  fat_g numeric(6, 1) check (fat_g is null or fat_g >= 0),
  barcode text check (barcode is null or char_length(barcode) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index pantry_items_user_name_idx on public.pantry_items (user_id, lower(name));
alter table public.pantry_items enable row level security;
create policy "pantry_items_select_own" on public.pantry_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "pantry_items_insert_own" on public.pantry_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "pantry_items_update_own" on public.pantry_items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "pantry_items_delete_own" on public.pantry_items for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.pantry_items from anon;
grant select, insert, update, delete on public.pantry_items to authenticated;

-- Grocery list. One row per food; adding it again raises qty.
create table public.grocery_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  qty numeric(7, 2) not null default 1 check (qty > 0 and qty <= 9999),
  section text not null default 'other' check (section in ('produce', 'meat', 'dairy', 'pantry', 'frozen', 'other')),
  location text not null default 'pantry' check (location in ('fridge', 'pantry', 'freezer')),
  checked boolean not null default false,
  staple boolean not null default false,
  serving_label text check (serving_label is null or char_length(serving_label) <= 60),
  calories numeric(7, 1) check (calories is null or calories >= 0),
  protein_g numeric(6, 1) check (protein_g is null or protein_g >= 0),
  carbs_g numeric(6, 1) check (carbs_g is null or carbs_g >= 0),
  fat_g numeric(6, 1) check (fat_g is null or fat_g >= 0),
  created_at timestamptz not null default now()
);
create unique index grocery_items_user_name_idx on public.grocery_items (user_id, lower(name));
alter table public.grocery_items enable row level security;
create policy "grocery_items_select_own" on public.grocery_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "grocery_items_insert_own" on public.grocery_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "grocery_items_update_own" on public.grocery_items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "grocery_items_delete_own" on public.grocery_items for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.grocery_items from anon;
grant select, insert, update, delete on public.grocery_items to authenticated;
