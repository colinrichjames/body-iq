import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, formatDay } from "@/lib/dates";
import {
  bodyWeightReply,
  findExercise,
  fuelReply,
  helpReply,
  lastLiftReply,
  nextLiftReply,
  parseIntent,
  raceReply,
  readinessReply,
  scoreReply,
  sessionReply,
  todayReply,
  unknownReply,
  type ActionCard,
  type Focus,
  type LiftSession,
  type Reply,
} from "@/lib/coach-chat";
import { parseAction, parseDay, type CtxWorkout } from "@/lib/coach-actions";
import { buildMeal, buildWorkout, resolvePart, searchTerm, type FoodSources, type LiftHistory, type Proposal } from "@/lib/coach-build";
import { parseMealRequest, parseWorkoutRequest } from "@/lib/coach-nl";
import { afterSessionReply, fuelLeftReply, injuryReply, longRunReply, planReply, raceReadyReply, stalledReply, weekAheadReply, type Sess } from "@/lib/coach-reads";
import { beforeSessionReply } from "./fuel-before";
import { downgradeCard, findDowngrade, loadReview, offerText } from "./offers";
import { loadCoach } from "@/lib/coach-data";
import { itemToFood, type Food } from "@/lib/food";
import { searchOff } from "@/lib/off-search";
import { computeInsights } from "@/lib/insights";
import { classify } from "@/lib/intensity";
import { loadNutritionDays } from "@/lib/nutrition-data";
import { loadHistory } from "@/lib/progression-data";
import { suggestNext } from "@/lib/progression";
import { loadSeasonPhase } from "@/lib/race-phase";
import { PEAKS } from "@/lib/plan";
import { timelineText, type SeasonWeek } from "@/lib/season";
import { computeReadiness, mergeCheckins } from "@/lib/readiness";
import { newestScanFirst } from "@/lib/scan-order";
import { targetsFor } from "@/lib/targets";
import type { BodyScan, DailyHealth, Profile, Race, RecoveryCheckin, Workout } from "@/lib/types";

export type AskCtx = { workoutId?: string; focus?: Focus };
type Db = SupabaseClient;

const SESS_COLS = "id,title,sport,status,workout_date,planned_duration_min,actual_duration_min,planned_distance_km,distance_unit,structure";
const TARGET_COLS = "calorie_target,protein_target_g,carbs_target_g,fat_target_g,rest_calorie_target,rest_protein_g,rest_carbs_g,rest_fat_g";

async function liftSessions(supabase: Db, exercise: string): Promise<LiftSession[]> {
  const { data } = await supabase
    .from("workout_sets")
    .select("weight_lb,reps,rpe,skipped,set_number,workouts!inner(workout_date,status)")
    .eq("exercise", exercise)
    .eq("workouts.status", "completed")
    .order("created_at", { ascending: false })
    .limit(120);
  type Row = {
    weight_lb: number | string | null;
    reps: number | null;
    rpe: number | string | null;
    skipped: boolean;
    set_number: number;
    workouts: { workout_date: string } | { workout_date: string }[];
  };
  const byDate = new Map<string, LiftSession>();
  for (const r of (data ?? []) as unknown as Row[]) {
    const date = (Array.isArray(r.workouts) ? r.workouts[0] : r.workouts).workout_date;
    const s = byDate.get(date) ?? { date, sets: [] };
    s.sets.push({
      weight: r.weight_lb === null ? null : Number(r.weight_lb),
      reps: r.reps,
      rpe: r.rpe === null ? null : Number(r.rpe),
      skipped: r.skipped,
    });
    byDate.set(date, s);
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
}

async function distinctExercises(supabase: Db): Promise<string[]> {
  const { data } = await supabase.from("workout_sets").select("exercise").order("created_at", { ascending: false }).limit(1500);
  return [...new Set((data ?? []).map((n) => n.exercise as string))];
}

/** Saves proposals as "proposed" rows and returns the cards. Nothing changes until the user confirms. */
async function saveProposals(
  supabase: Db,
  props: ({ kind: string; params: Record<string, unknown>; title: string; lines: string[] } & {
    fields?: Proposal["fields"];
  })[],
): Promise<ActionCard[] | null> {
  const cards: ActionCard[] = [];
  for (const p of props) {
    const { data, error } = await supabase
      .from("coach_actions")
      .insert({
        kind: p.kind,
        summary: p.title,
        params: p.params,
        status: "proposed",
      })
      .select("id")
      .single<{ id: string }>();
    if (error || !data) return null;
    cards.push({
      id: data.id,
      title: p.title,
      lines: p.lines,
      status: "proposed",
      ...(p.fields?.length ? { fields: p.fields } : {}),
    });
  }
  return cards;
}
const SAVE_FAIL: Reply = {
  text: "I couldn't prepare that change, so nothing was changed. Try again in a moment.",
};

async function dayTotals(supabase: Db, userId: string, day: string) {
  const [days, profile, wk] = await Promise.all([
    loadNutritionDays(supabase, day),
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>(),
    supabase.from("workouts").select("*").eq("workout_date", day).returns<Workout[]>(),
  ]);
  const d = days.find((x) => x.day === day);
  const eaten = d
    ? {
        calories: d.calories ?? 0,
        protein: d.protein_g ?? 0,
        carbs: d.carbs_g ?? 0,
        fat: d.fat_g ?? 0,
      }
    : null;
  return {
    eaten,
    targets: targetsFor(day, wk.data ?? [], profile.data ?? null),
    profile: profile.data ?? null,
    workouts: wk.data ?? [],
  };
}

/** Foods the user could mean: saved, recent, and (only when nothing local matches) Open Food Facts. */
async function foodSources(supabase: Db, userId: string, names: string[]): Promise<FoodSources[]> {
  const { data: rec } = await supabase.from("food_entries").select("name,brand,amount_label,calories,protein_g,carbs_g,fat_g,sodium_mg,sugar_g,fiber_g").order("created_at", { ascending: false }).limit(300);
  const recent: Food[] = (rec ?? []).map((r) =>
    itemToFood({
      name: r.name,
      brand: r.brand,
      amount_label: r.amount_label,
      calories: Number(r.calories),
      protein_g: Number(r.protein_g),
      carbs_g: Number(r.carbs_g),
      fat_g: Number(r.fat_g),
      sodium_mg: r.sodium_mg === null ? null : Number(r.sodium_mg),
      sugar_g: r.sugar_g === null ? null : Number(r.sugar_g),
      fiber_g: r.fiber_g === null ? null : Number(r.fiber_g),
    }),
  );
  const out: FoodSources[] = [];
  for (const name of names) {
    const term = searchTerm(name).replace(/[%_]/g, "");
    const { data: mine } = await supabase.from("custom_foods").select("*").eq("user_id", userId).ilike("name", `%${term}%`).limit(5);
    const saved: Food[] = (mine ?? []).map((m) => ({
      source: "custom" as const,
      id: m.id,
      barcode: m.barcode,
      name: m.name,
      brand: m.brand,
      servingLabel: m.serving_label,
      calories: Number(m.calories),
      protein_g: Number(m.protein_g),
      carbs_g: Number(m.carbs_g),
      fat_g: Number(m.fat_g),
      sodium_mg: null,
      sugar_g: null,
      fiber_g: null,
    }));
    out.push({ saved, recent, off: [] });
  }
  return out;
}

async function mealReply(supabase: Db, userId: string, req: NonNullable<ReturnType<typeof parseMealRequest>>, hour: number, today: string): Promise<Reply> {
  const srcs = await foodSources(
    supabase,
    userId,
    req.parts.map((p) => p.name),
  );
  const resolved = req.parts.map((p, i) => resolvePart(p, srcs[i]));
  for (let i = 0; i < resolved.length; i++) {
    if (!resolved[i]) {
      const off = await searchOff(searchTerm(req.parts[i].name));
      resolved[i] = resolvePart(req.parts[i], { ...srcs[i], off });
    }
  }
  const built = buildMeal(req, resolved, hour, today);
  if ("ask" in built) return { text: built.ask, focus: {} };
  const cards = await saveProposals(supabase, [built.proposal]);
  if (!cards) return SAVE_FAIL;
  return {
    text: "Here's the meal I'd log. Check it, change anything you like, then confirm.",
    actions: cards,
    focus: {
      day: req.day,
      topic: "fuel",
      meal: { day: req.day, items: built.proposal.params.items as never },
    },
  };
}

async function workoutReply(supabase: Db, req: Exclude<ReturnType<typeof parseWorkoutRequest>, null | { ask: string }>): Promise<Reply> {
  let history: LiftHistory[] = [];
  if (req.kind === "lift") {
    const { data } = await supabase.from("workout_sets").select("exercise,weight_lb,reps,created_at").not("weight_lb", "is", null).order("created_at", { ascending: false }).limit(600);
    const seen = new Map<string, LiftHistory>();
    for (const r of data ?? [])
      if (!seen.has(r.exercise as string))
        seen.set(r.exercise as string, {
          name: r.exercise as string,
          weightLb: Number(r.weight_lb),
          sets: null,
          reps: r.reps as number | null,
        });
    history = [...seen.values()];
  }
  const built = buildWorkout(req, history);
  if ("ask" in built) return { text: built.ask };
  const cards = await saveProposals(supabase, [built.proposal]);
  if (!cards) return SAVE_FAIL;
  return {
    text: "Here's the workout I'd add. Check it, change anything you like, then confirm.",
    actions: cards,
  };
}

const FUEL_IDEAS: Record<"protein" | "calories" | "carbs" | "fat", string[]> = {
  protein: ["a whey shake (24 g)", "170 g plain Greek yogurt (17 g)", "100 g cooked chicken breast (31 g)"],
  calories: ["a peanut butter sandwich", "a bagel with peanut butter", "rice with chicken"],
  carbs: ["a cup of cooked rice (45 g)", "a banana (27 g)", "a plain bagel (55 g)"],
  fat: ["2 tbsp peanut butter (16 g)", "half an avocado (11 g)", "28 g almonds (14 g)"],
};

/**
 * Answers one question from the signed-in user's own data. Reads never write. A request to change something becomes a
 * proposal card that is saved as "proposed" and changes nothing until confirmed. Any failure turns into an honest
 * "couldn't load that" instead of a guess.
 */
export async function answerCoach(supabase: Db, userId: string, text: string, ctx: AskCtx, today: string, hour: number): Promise<Reply> {
  const question = String(text ?? "").slice(0, 300);
  const focus = ctx.focus ?? {};
  const focusId = focus.workoutId ?? ctx.workoutId;
  const [{ data: ws }, { data: rs }, { data: prof }] = await Promise.all([
    supabase
      .from("workouts")
      .select("id,title,sport,status,workout_date,structure,planned_duration_min,planned_distance_km,race_id,generated")
      .gte("workout_date", addDays(today, -7))
      .lte("workout_date", addDays(today, 60))
      .returns<CtxWorkout[]>(),
    supabase.from("races").select("id,name,race_date").gte("race_date", today).order("race_date").limit(3).returns<{ id: string; name: string; race_date: string }[]>(),
    supabase.from("profiles").select(TARGET_COLS).maybeSingle<Record<string, number | null>>(),
  ]);
  const pctx = {
    today,
    workouts: ws ?? [],
    races: rs ?? [],
    focusId,
    targets: prof ?? undefined,
  };

  // "What's today's workout? Actually move it to Friday": answer the question, then show the action card.
  const parts = question
    .split(/(?<=[?.!])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (parts.length >= 2 && /\?$/.test(parts[0])) {
    const rest = parts
      .slice(1)
      .join(" ")
      .replace(/^(actually|also|and|then|now|but)[,]?\s+/i, "");
    // The question is answered first, so "it" in the action means the session the answer was about.
    const probe = parseAction(rest, { ...pctx, focusId: undefined });
    const needsFocus = parseAction(rest, pctx);
    if ((probe && "proposals" in probe) || (needsFocus && "proposals" in needsFocus) || /\b(it|that)\b/i.test(rest)) {
      const first = await answerCoach(supabase, userId, parts[0], ctx, today, hour);
      const act = parseAction(rest, { ...pctx, focusId: first.focus?.workoutId ?? focusId });
      if (act && "proposals" in act) {
        const cards = await saveProposals(supabase, act.proposals);
        if (!cards) return SAVE_FAIL;
        return { ...first, lines: [...(first.lines ?? []), "", "And the change you asked for. Nothing happens until you confirm:"], actions: [...(first.actions ?? []), ...cards], focus: { ...focus, ...first.focus } };
      }
      if (act && "ask" in act) return { ...first, lines: [...(first.lines ?? []), "", act.ask] };
    }
  }

  const t = question.toLowerCase().trim();
  // Follow-ups that lean on what was just discussed.
  const follow = t.match(/^(?:and |what about |how about |and what about )(.+?)\??$/);
  if (follow && focus.topic === "today") {
    const day = parseDay(follow[1], today);
    if (day) return dayReply(supabase, day, today);
  }
  const again = t.match(/^(?:add|put|log)\s+(?:that|it|the same|those|this)\b.*?\b(breakfast|lunch|dinner|snack)\b/);
  if (again && focus.meal) {
    const items = focus.meal.items;
    const total = items.reduce((a, i) => a + i.calories, 0);
    const cards = await saveProposals(supabase, [
      {
        kind: "log_food",
        params: { day: focus.meal.day, meal: again[1], items },
        title: `Log to ${again[1]}: ${items.map((i) => i.name.replace(/\s*\(.*$/, "")).join(", ")}`,
        lines: [
          ...items.map((i) => `${i.name}${i.amount_label ? ` (${i.amount_label})` : ""}: ${Math.round(i.calories)} cal, ${i.protein_g} g protein.`),
          `Total: ${Math.round(total)} cal. Same foods and portions as the last meal I showed you.`,
        ],
      },
    ]);
    if (!cards) return SAVE_FAIL;
    return {
      text: `Same meal again, to ${again[1]}. Nothing happens until you confirm.`,
      actions: cards,
      focus,
    };
  }

  const mealReq = parseMealRequest(question, { today });
  if (mealReq) return mealReply(supabase, userId, mealReq, hour, today);
  const wReq = parseWorkoutRequest(question, { today });
  if (wReq && "ask" in wReq) return { text: wReq.ask };
  if (wReq) return workoutReply(supabase, wReq);

  const act = parseAction(question, pctx);
  if (act && "ask" in act) return { text: act.ask };
  if (act) {
    const cards = await saveProposals(supabase, act.proposals);
    if (!cards) return SAVE_FAIL;
    const w = act.proposals.map((p) => p.params).find((p) => typeof p.id === "string");
    return {
      text: "Here's what I'd change. Nothing happens until you confirm.",
      actions: cards,
      focus: { ...focus, ...(w ? { workoutId: String(w.id) } : {}) },
    };
  }

  {
    const intent = parseIntent(question);
    switch (intent.kind) {
      case "review":
        return (
          (await loadReview(supabase, userId, today)) ?? {
            text: "I don't have anything logged for last week (Monday to Sunday), so there's nothing to review yet.",
          }
        );
      case "help":
        return helpReply();
      case "unknown":
        return unknownReply();
      case "today":
        return dayReply(supabase, today, today, true);
      case "plan": {
        const [phase, race, wk, plan] = await Promise.all([
          loadSeasonPhase(supabase, today),
          supabase.from("races").select("*").gte("race_date", today).order("race_date").limit(1).maybeSingle<Race>(),
          supabase
            .from("workouts")
            .select(SESS_COLS)
            .gte("workout_date", addDays(today, -((new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7)))
            .lte("workout_date", addDays(today, 6 - ((new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7)))
            .returns<Sess[]>(),
          supabase.from("season_plans").select("timeline").eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle<{ timeline?: { weeks?: SeasonWeek[] } }>(),
        ]);
        const r = race.data;
        const weeks = (plan.data?.timeline?.weeks ?? []).filter((w) => w.weekEnd >= today && (!r || w.targetId === r.id));
        const reply = planReply({
          today,
          phase: phase
            ? {
                label: phase.label,
                week: phase.week,
                totalWeeks: phase.totalWeeks,
                blurb: phase.blurb,
              }
            : null,
          weekSessions: wk.data ?? [],
          race: r
            ? {
                name: r.name,
                date: r.race_date,
                role: `${r.priority} race`,
                taper: `${PEAKS[r.race_type].taperWeeks}-week taper`,
              }
            : null,
          buildUp: weeks.length ? timelineText(weeks) : null,
        });
        return { ...reply, focus: { topic: "plan" } };
      }
      case "week_ahead": {
        const { data } = await supabase.from("workouts").select(SESS_COLS).gte("workout_date", today).lte("workout_date", addDays(today, 6)).order("workout_date").returns<Sess[]>();
        return {
          ...weekAheadReply(today, data ?? []),
          focus: { topic: "plan" },
        };
      }
      case "fuel_left": {
        const d = await dayTotals(supabase, userId, today);
        const key = intent.macro;
        const eaten = d.eaten
          ? (
              {
                protein: d.eaten.protein,
                calories: d.eaten.calories,
                carbs: d.eaten.carbs,
                fat: d.eaten.fat,
              } as const
            )[key]
          : 0;
        const target = d.targets
          ? ((
              {
                protein: d.targets.protein,
                calories: d.targets.calories,
                carbs: d.targets.carbs,
                fat: d.targets.fat,
              } as const
            )[key] ?? null)
          : null;
        return {
          ...fuelLeftReply(key, eaten, target, FUEL_IDEAS[key]),
          focus: { day: today, topic: "fuel" },
        };
      }
      case "fuel_before":
        return beforeSessionReply(supabase, userId, today);
      case "fuel_after": {
        const d = await dayTotals(supabase, userId, today);
        const { data: yest } = await supabase.from("workouts").select(SESS_COLS).eq("workout_date", addDays(today, -1)).eq("status", "completed").returns<Sess[]>();
        const todays = d.workouts as unknown as Sess[];
        const long = /\blong\b/.test(t);
        const pool = [...todays.filter((w) => w.status === "completed" || w.status === "in_progress"), ...todays.filter((w) => w.status === "planned"), ...(yest ?? [])].filter((w) => w.sport !== "mobility");
        let longRun: Sess | null = long ? (pool.find((w) => /long/i.test(w.title)) ?? null) : null;
        if (long && !longRun) {
          const { data: near } = await supabase
            .from("workouts")
            .select(SESS_COLS)
            .gte("workout_date", addDays(today, -2))
            .lte("workout_date", addDays(today, 7))
            .ilike("title", "%long%")
            .neq("status", "skipped")
            .order("workout_date")
            .returns<Sess[]>();
          longRun = (near ?? []).find((w) => w.sport === "run") ?? (near ?? [])[0] ?? null;
        }
        const pick = longRun ?? pool.find((w) => w.sport !== "strength") ?? pool[0] ?? null;
        const { data: scan } = await newestScanFirst(supabase.from("body_scans").select("weight_lb")).limit(1).returns<{ weight_lb: number | null }[]>();
        const lb = scan?.[0]?.weight_lb ?? null;
        const rem = d.targets
          ? {
              calories: d.targets.calories === null ? null : d.targets.calories - (d.eaten?.calories ?? 0),
              protein: d.targets.protein === null ? null : d.targets.protein - (d.eaten?.protein ?? 0),
              carbs: d.targets.carbs === null ? null : d.targets.carbs - (d.eaten?.carbs ?? 0),
            }
          : { calories: null, protein: null, carbs: null };
        return {
          ...afterSessionReply({
            session: pick,
            planned: !!pick && pick.status === "planned",
            remaining: rem,
            weightKg: lb ? Number(lb) / 2.2046226218 : null,
          }),
          focus: { day: today, topic: "fuel" },
        };
      }
      case "stalled": {
        const exercise = intent.query ? findExercise(intent.query, await distinctExercises(supabase)) : null;
        return stalledReply(exercise, intent.query, exercise ? await liftSessions(supabase, exercise) : []);
      }
      case "race_ready":
      case "long_run": {
        const [race, hist, next] = await Promise.all([
          supabase.from("races").select("*").gte("race_date", today).order("race_date").limit(1).maybeSingle<Race>(),
          supabase.from("workouts").select(SESS_COLS).gte("workout_date", addDays(today, -60)).lt("workout_date", today).returns<Sess[]>(),
          supabase.from("workouts").select(SESS_COLS).gte("workout_date", today).lte("workout_date", addDays(today, 14)).eq("sport", "run").eq("status", "planned").order("workout_date").returns<Sess[]>(),
        ]);
        const r = race.data;
        const sessions = hist.data ?? [];
        if (intent.kind === "long_run")
          return longRunReply({
            today,
            race: r,
            sessions,
            scheduled: (next.data ?? []).find((w) => /long/i.test(w.title)) ?? null,
          });
        if (!r)
          return {
            text: "You don't have a race on the calendar, so there's nothing to be ready for yet.",
            links: [{ label: "Add a race", href: "/races" }],
          };
        const phase = await loadSeasonPhase(supabase, today);
        return raceReadyReply({
          today,
          race: r,
          sessions,
          phaseText: phase?.text ?? null,
        });
      }
      case "injury": {
        const reply = injuryReply((ws ?? []).some((w) => w.workout_date === today && w.status === "planned"));
        const skip = parseAction("skip today's workout", pctx);
        if (skip && "proposals" in skip) {
          const cards = await saveProposals(supabase, skip.proposals);
          if (cards) return { ...reply, actions: cards };
        }
        return reply;
      }
      case "fuel": {
        const [days, profile, wk] = await Promise.all([
          loadNutritionDays(supabase, today),
          supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>(),
          supabase.from("workouts").select("*").eq("workout_date", today).returns<Workout[]>(),
        ]);
        const d = days.find((x) => x.day === today);
        return {
          ...fuelReply(
            "today",
            d
              ? {
                  calories: d.calories ?? 0,
                  protein: d.protein_g ?? 0,
                  carbs: d.carbs_g ?? 0,
                  fat: d.fat_g ?? 0,
                }
              : null,
            targetsFor(today, wk.data ?? [], profile.data ?? null),
          ),
          focus: { day: today, topic: "fuel" },
        };
      }
      case "lift_last":
      case "lift_next": {
        const { data: names } = await supabase.from("workout_sets").select("exercise").order("created_at", { ascending: false }).limit(1500);
        const distinct = [...new Set((names ?? []).map((n) => n.exercise as string))];
        const exercise = findExercise(intent.query, distinct);
        if (!exercise) return intent.kind === "lift_last" ? lastLiftReply(null, intent.query, []) : nextLiftReply(null, intent.query, null, null);
        const sessions = await liftSessions(supabase, exercise);
        if (intent.kind === "lift_last") return lastLiftReply(exercise, intent.query, sessions);
        const hist = await loadHistory(supabase, today, { names: [exercise] });
        const lastReps = (sessions[0]?.sets ?? [])
          .filter((s) => !s.skipped && s.reps)
          .map((s) => s.reps as number)
          .sort((a, b) => a - b);
        const reps = lastReps.length ? lastReps[Math.floor(lastReps.length / 2)] : null;
        return nextLiftReply(exercise, intent.query, reps ? suggestNext(exercise, hist[exercise] ?? [], reps) : null, reps);
      }
      case "body_weight": {
        const [{ data: scans }, profile, days] = await Promise.all([
          newestScanFirst(supabase.from("body_scans").select("*")).limit(2).returns<BodyScan[]>(),
          supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>(),
          loadNutritionDays(supabase, addDays(today, -6)),
        ]);
        const coach = await loadCoach(supabase, today, profile.data ?? null);
        const logged = days.filter((d) => (d.calories ?? 0) > 0);
        return bodyWeightReply(scans ?? [], {
          trendWeight: coach.trend?.trendWeight ?? null,
          ratePerWeek: coach.trend?.ratePerWeek ?? null,
          avgCalories: logged.length ? logged.reduce((a, d) => a + (d.calories ?? 0), 0) / logged.length : null,
          targetCalories: profile.data?.calorie_target ?? null,
          loggedDays: logged.length,
        });
      }
      case "score": {
        const [scans, wk, nutrition, profile, races, health, checks] = await Promise.all([
          newestScanFirst(supabase.from("body_scans").select("*")).limit(2).returns<BodyScan[]>(),
          supabase.from("workouts").select("*").gte("workout_date", addDays(today, -27)).lte("workout_date", addDays(today, 1)).returns<Workout[]>(),
          loadNutritionDays(supabase, addDays(today, -13)),
          supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>(),
          supabase.from("races").select("*").gte("race_date", today).order("race_date").limit(1).returns<Race[]>(),
          supabase.from("daily_health").select("*").order("day", { ascending: false }).limit(14).returns<DailyHealth[]>(),
          supabase.from("recovery_checkins").select("day,sleep_hours,soreness,energy").order("day", { ascending: false }).limit(14).returns<RecoveryCheckin[]>(),
        ]);
        const nextRace = races.data?.[0] ?? null;
        const ins = computeInsights({
          today,
          scans: scans.data ?? [],
          workouts: wk.data ?? [],
          nutrition,
          health: mergeCheckins(health.data ?? [], checks.data ?? []),
          profile: profile.data ?? null,
          nextRace,
        });
        return scoreReply(ins.score, ins.available, ins.categories);
      }
      case "readiness": {
        const [health, checks, wk] = await Promise.all([
          supabase.from("daily_health").select("*").order("day", { ascending: false }).limit(14).returns<DailyHealth[]>(),
          supabase.from("recovery_checkins").select("day,sleep_hours,soreness,energy").order("day", { ascending: false }).limit(14).returns<RecoveryCheckin[]>(),
          supabase.from("workouts").select("*").eq("workout_date", today).returns<Workout[]>(),
        ]);
        const hard = (wk.data ?? []).find((w) => w.status === "planned" && classify(w).level === "hard") ?? null;
        const reply = readinessReply(computeReadiness(mergeCheckins(health.data ?? [], checks.data ?? [])), hard);
        const down = await findDowngrade(supabase, today);
        const card = down ? await downgradeCard(supabase, down) : null;
        return down && card
          ? {
              ...reply,
              lines: [...(reply.lines ?? []), "Want me to make it easier? Nothing changes unless you confirm."],
              actions: [card],
            }
          : reply;
      }
      case "race": {
        const { data: races } = await supabase.from("races").select("*").gte("race_date", today).order("race_date").limit(1).returns<Race[]>();
        const race = races?.[0] ?? null;
        let phase: string | null = null;
        if (race) {
          phase = (await loadSeasonPhase(supabase, today))?.label ?? null;
        }
        return raceReply(race, today, phase);
      }
      case "session": {
        if (!ctx.workoutId) return sessionReply(null, []);
        const { data: w } = await supabase.from("workouts").select("*").eq("id", ctx.workoutId).maybeSingle<Workout>();
        if (!w) return { text: "I couldn't find that session." };
        const { data: sets } = await supabase.from("workout_sets").select("exercise,weight_lb,reps,skipped").eq("workout_id", w.id);
        return sessionReply(
          w,
          (sets ?? []).map((s) => ({
            exercise: s.exercise as string,
            weight: s.weight_lb === null ? null : Number(s.weight_lb),
            reps: s.reps as number | null,
            skipped: s.skipped as boolean,
          })),
        );
      }
    }
  }
  return unknownReply();
}

/** Sessions on one day, with what's next when the day is done. Sets the conversation's focus on the session. */
async function dayReply(supabase: Db, day: string, today: string, offers = false): Promise<Reply> {
  const { data } = await supabase.from("workouts").select("*").gte("workout_date", day).lte("workout_date", addDays(day, 14)).order("workout_date").returns<Workout[]>();
  const rows = data ?? [];
  const word = day === today ? "today" : day === addDays(today, 1) ? "tomorrow" : formatDay(day, { weekday: true });
  const reply = todayReply(
    day,
    rows.filter((w) => w.workout_date === day),
    rows.find((w) => w.workout_date > day && w.status === "planned") ?? null,
    word,
  );
  if (!offers) return reply;
  const down = await findDowngrade(supabase, today);
  const card = down ? await downgradeCard(supabase, down) : null;
  return down && card
    ? {
        ...reply,
        lines: [...(reply.lines ?? []), offerText(down)],
        actions: [card],
      }
    : reply;
}
