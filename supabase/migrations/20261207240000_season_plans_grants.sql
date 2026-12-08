-- season_plans had row-level policies but no table grants for the signed-in role, so every read and write
-- returned 403 and "Apply" on the season preview failed. RLS still limits each user to their own rows.
grant select, insert, update, delete on public.season_plans to authenticated;
