import type { SupabaseClient } from "@supabase/supabase-js";
import type { Reply } from "@/lib/coach-chat";
import { loadDayData } from "@/lib/day-data";
import { toMin } from "@/lib/day-plan";
import { sanitizeFuel } from "@/lib/fuel-plan";
import { loadPantry } from "@/lib/pantry-data";
import { sessionFuel } from "@/lib/session-fuel";

/** "What can I eat before my ride?" from the fuel plan and the pantry: the exact food, amount, time and macros. */
export async function beforeSessionReply(supabase: SupabaseClient, userId: string, today: string): Promise<Reply> {
  const [data, pantry] = await Promise.all([loadDayData(supabase, userId, [today]), loadPantry(supabase)]);
  const ws = data.workouts.filter((w) => w.workout_date === today && w.status !== "skipped" && w.sport !== "mobility");
  const open = ws.filter((w) => w.status === "planned" || w.status === "in_progress").sort((a, b) => ((a.start_time ?? "99") < (b.start_time ?? "99") ? -1 : 1));
  const next = open[0];
  if (!next) return { text: ws.length ? "Everything planned today is done, so there is nothing to eat before." : "You have no session planned today, so there is nothing to fuel before.", links: [{ label: "Plan the day", href: "/day" }] };
  const setup = sanitizeFuel((data.profile?.plan_prefs as { fuel?: unknown } | null | undefined)?.fuel);
  const plan = sessionFuel({ sessions: ws.map((w) => ({ id: w.id, title: w.title, sport: w.sport, minutes: w.planned_duration_min ?? w.actual_duration_min ?? 0, start: w.start_time ? toMin(w.start_time) : null })), pantry, setup, date: today, today, weightLb: setup?.weightLb ?? 170 });
  const slot = plan.slots.find((s) => s.id === `${next.id}:before`) ?? plan.slots.find((s) => s.id.endsWith(":between") && s.title.endsWith(next.title));
  if (!slot) return { text: `${next.title} is short enough that you don't need a special pre-session snack. Water and a normal meal an hour or two before is fine.`, links: [{ label: "Fuel plan", href: "/day" }] };
  const o = slot.options[0];
  if (!o?.picks.length) return { text: `For ${next.title} you want about ${slot.goal.carbs} g of easy carbs ${slot.timeText}, and nothing in your pantry fits.`, lines: o?.missing.length ? [`Add to your grocery list: ${o.missing.join(", ")}`] : undefined, links: [{ label: "Pantry and grocery list", href: "/nutrition/pantry" }] };
  return {
    text: `Before ${next.title}, ${slot.timeText}: ${o.picks.map((p) => `${p.label} ${p.name}`).join(" + ")}.`,
    lines: [`${o.totals.calories} cal, ${o.totals.carbs_g} g carbs, ${o.totals.protein_g} g protein, ${o.totals.fat_g} g fat.`, slot.why, ...(slot.options.length > 1 ? ["Swap options and log it on the day page."] : [])],
    links: [{ label: "Open fuel plan", href: "/day" }],
  };
}
