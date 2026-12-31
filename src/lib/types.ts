export type ScanSource = "inbody" | "dexa" | "scale" | "manual";

export type BodyScan = {
  id: string;
  user_id: string;
  scanned_at: string;
  source: ScanSource;
  weight_lb: number | null;
  body_fat_pct: number | null;
  skeletal_muscle_lb: number | null;
  fat_mass_lb: number | null;
  notes: string | null;
  created_at: string;
};

export type RaceType =
  | "marathon"
  | "half_marathon"
  | "10k"
  | "5k"
  | "triathlon_sprint"
  | "triathlon_olympic"
  | "triathlon_70_3"
  | "triathlon_140_6"
  | "hyrox_single"
  | "hyrox_doubles";

export type Race = {
  id: string;
  user_id: string;
  name: string;
  race_type: RaceType;
  race_date: string;
  location: string | null;
  goal: string | null;
  priority: "A" | "B" | "C";
  goal_time_sec: number | null;
  created_at: string;
};

export type Sport = "strength" | "run" | "bike" | "swim" | "hyrox" | "mobility" | "other";
export type WorkoutStatus = "planned" | "in_progress" | "completed" | "skipped";

/** Where a half-finished session stands. elapsedMs only counts time the player was open. */
export type WorkoutProgress = { stepIndex: number; blockIndex: number; elapsedMs: number; updatedAt: string; blocks?: BlockLog[]; /** Order the remaining sets will be done in, as `exercise#set` keys. */ order?: string[]; /** Sets per exercise when changed during the session. */ totals?: Record<string, number> };

/** One logged set from the player. A skipped set is kept on purpose so history shows it. */
export type SetLog = { exercise: string; set_number: number; reps: number | null; weight_lb: number | null; rpe?: number | null; skipped?: boolean; /** Free text such as "back squat" or "seated". */ note?: string | null };

/** Result of one block (HYROX station, run leg...). seconds is null when skipped. */
export type BlockLog = { name: string; seconds: number | null; skipped: boolean };

export type Exercise = {
  name: string;
  sets?: number;
  reps?: number;
  /** Timed hold, e.g. a plank. Logged as seconds. */
  seconds?: number;
  weight_lb?: number;
  rest_sec?: number;
  /** "m" when reps holds metres (carries, sled, rowing) so the player labels it Metres. */
  unit?: "m";
  note?: string;
};

export type Block = {
  name: string;
  detail: string;
  minutes?: number;
  /** Set when the block was swapped to gym equipment; holds the Hyrox original so it can be restored. */
  original?: { name: string; detail: string };
};

export type WorkoutStructure = {
  exercises?: Exercise[];
  /** When set, exercises run as a circuit: all exercises in order, rest only between rounds. */
  rounds?: number;
  /** Rest between rounds (circuit) or sets (straight sets) when an exercise has no rest_sec. */
  rest_sec?: number;
  blocks?: Block[];
};

export type Workout = {
  id: string;
  user_id: string;
  workout_date: string;
  sport: Sport;
  title: string;
  description: string | null;
  planned_duration_min: number | null;
  structure: WorkoutStructure | null;
  status: WorkoutStatus;
  progress: WorkoutProgress | null;
  block_results: BlockLog[] | null;
  race_id: string | null;
  generated: boolean;
  actual_duration_min: number | null;
  actual_distance_km: number | null;
  planned_distance_km: number | null;
  distance_unit: "mi" | "km";
  avg_hr: number | null;
  avg_power: number | null;
  activity_id: string | null;
  rpe: number | null;
  /** How the session felt, 1 (awful) to 5 (great). */
  feel: number | null;
  /** One-tap rating after a session: too easy, about right, too hard. */
  effort: "easy" | "right" | "hard" | null;
  /** Half of the day when the athlete uses a weekly template. */
  slot: "am" | "pm" | null;
  /** Planned start, "HH:MM:SS". */
  start_time?: string | null;
  /** One line on why the generator put this session here. */
  purpose: string | null;
  notes: string | null;
  fuel_carbs_g: number | null;
  fluid_ml: number | null;
  sodium_mg: number | null;
  completed_at: string | null;
  /** Set when the user accepted or dismissed the coach's offer about this skipped or missed session. */
  adaptation_handled_at: string | null;
  created_at: string;
};

export type WorkoutSet = {
  id: string;
  user_id: string;
  workout_id: string;
  exercise: string;
  set_number: number;
  reps: number | null;
  weight_lb: number | null;
  rpe: number | null;
  skipped: boolean;
  note: string | null;
  created_at: string;
};

export type NutritionDay = {
  user_id: string;
  day: string;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  sodium_mg: number | null;
  sugar_g: number | null;
  fiber_g: number | null;
  source: string;
};

export type Profile = {
  id: string;
  display_name: string | null;
  coach_name: string | null;
  coach_avatar: string | null;
  unit_system: "imperial" | "metric";
  calorie_target: number | null;
  protein_target_g: number | null;
  carbs_target_g: number | null;
  fat_target_g: number | null;
  rest_calorie_target: number | null;
  rest_protein_g: number | null;
  rest_carbs_g: number | null;
  rest_fat_g: number | null;
  /** Keep protein fixed when planned calories change. */
  protein_locked?: boolean;
  /** Default work week, Monday = 0. */
  work_pattern?: unknown;
  dismissed_moves?: string[] | null;
  ai_enabled?: boolean | null;
  /** Let today's calories go past planned + 15%. */
  allow_over_plan?: boolean;
  onboarding_dismissed_at: string | null;
  goal_mode: "lose" | "maintain" | "gain" | null;
  goal_type: "lose_weight" | "lose_fat" | "build_muscle" | "maintain" | "performance" | "gain_weight" | null;
  goal_rate_lb_week: number | null;
  coach_checked_at: string | null;
  plan_prefs?: unknown;
};

export type HyroxBenchmark = {
  id: string;
  user_id: string;
  station: string;
  effort_date: string;
  time_sec: number;
  notes: string | null;
};

export type DailyHealth = {
  user_id: string;
  day: string;
  sleep_seconds: number | null;
  sleep_score: number | null;
  hrv_ms: number | null;
  resting_hr: number | null;
  body_battery_max: number | null;
  body_battery_min: number | null;
  stress_avg: number | null;
  steps: number | null;
};

/** A day's self-reported recovery, for people without a watch (or to add to one). Soreness and energy are 1-5. */
export type RecoveryCheckin = {
  user_id?: string;
  day: string;
  sleep_hours: number | null;
  soreness: number | null;
  energy: number | null;
  /** Manual resting heart rate and HRV, for days the watch has none. */
  rhr?: number | null;
  hrv_ms?: number | null;
  soreness_areas?: string[] | null;
  fatigue?: number | null;
  mood?: number | null;
  /** Felt stress, 1 (calm) to 5 (very stressed). */
  stress?: number | null;
  /** 0 none, 1 mild symptoms, 2 fever or flu-like. */
  illness?: number | null;
};

/** A day of recovery data: Garmin numbers, a manual check-in, or both. */
export type HealthDay = DailyHealth & { soreness?: number | null; energy?: number | null; manual?: boolean; soreness_areas?: string[]; fatigue?: number | null; mood?: number | null; stress_felt?: number | null; illness?: number };

export type SyncRun = {
  id: string;
  source: string;
  started_at: string;
  finished_at: string | null;
  status: "running" | "success" | "error";
  items: number | null;
  error: string | null;
  detail: { endpoints?: { name: string; status: number | string; count?: number }[] } | null;
};

export type WeighIn = { user_id?: string; day: string; weight_lb: number };
