-- Health log: the daily check-in grows resting HR, HRV, sore areas, fatigue, mood, stress and illness.
alter table public.recovery_checkins
  add column if not exists rhr smallint check (rhr is null or rhr between 25 and 140),
  add column if not exists hrv_ms smallint check (hrv_ms is null or hrv_ms between 5 and 300),
  add column if not exists soreness_areas text[] not null default '{}' check (cardinality(soreness_areas) <= 8),
  add column if not exists fatigue smallint check (fatigue is null or fatigue between 1 and 5),
  add column if not exists mood smallint check (mood is null or mood between 1 and 5),
  add column if not exists stress smallint check (stress is null or stress between 1 and 5),
  add column if not exists illness smallint not null default 0 check (illness between 0 and 2);
