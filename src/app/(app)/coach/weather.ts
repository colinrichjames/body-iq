import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActionCard } from "@/lib/coach-chat";
import { addDays } from "@/lib/dates";
import { sanitizeSeasonPrefs } from "@/lib/season";
import { fetchForecast, weatherProposals, type Planned } from "@/lib/weather";

/**
 * Swap proposals for the next ten days of outdoor sessions, as Swole Mate cards. They are saved as proposed actions
 * (re-using an open one for the same session) and nothing moves until the athlete confirms. Empty when no location is
 * set, the forecast can't be read, or the weather is fine.
 */
export async function weatherCards(db: SupabaseClient, userId: string, today: string): Promise<ActionCard[]> {
  const { data: prof } = await db.from("profiles").select("plan_prefs").eq("id", userId).maybeSingle<{ plan_prefs: unknown }>();
  const where = sanitizeSeasonPrefs(prof?.plan_prefs).weather;
  if (!where) return [];
  const [forecast, rows] = await Promise.all([
    fetchForecast(where.lat, where.lon, 10),
    db.from("workouts").select("id,workout_date,title,sport,status,planned_duration_min,race_id").gte("workout_date", today).lte("workout_date", addDays(today, 9)).returns<Planned[]>(),
  ]);
  if (!forecast.length) return [];
  const proposals = weatherProposals({ today, sessions: rows.data ?? [], forecast });
  const cards: ActionCard[] = [];
  for (const p of proposals.slice(0, 3)) {
    const { data: open } = await db.from("coach_actions").select("id").eq("kind", p.kind).eq("status", "proposed").eq("params->>id", p.workoutId).limit(1).maybeSingle<{ id: string }>();
    if (open) {
      cards.push({ id: open.id, title: p.title, lines: p.lines, status: "proposed" });
      continue;
    }
    const { data, error } = await db.from("coach_actions").insert({ kind: p.kind, summary: p.title, params: p.params, status: "proposed" }).select("id").single<{ id: string }>();
    if (!error && data) cards.push({ id: data.id, title: p.title, lines: p.lines, status: "proposed" });
  }
  return cards;
}
