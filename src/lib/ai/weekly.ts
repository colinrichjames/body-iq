import { reviewWeek } from "../weekly-review";
import { loadTrend, type LoadTrend } from "../trends";
import { SYSTEM_RULES } from "./context";

/**
 * The weekly coach review. The app computes every number and picks the (at most three) things worth saying, each with
 * its own action link. The model only words them. If its text invents a number or an id, the app's own wording is used.
 */

export type WeekFacts = {
  week: { start: string; end: string };
  sessions: { due: number; done: number; skipped: number; minutes: number };
  fuel: { loggedDays: number; avgCalories: number | null; calorieTarget: number | null; proteinHitDays: number; proteinLoggedDays: number };
  sleep: { nights: number; avgHours: number | null };
  recovery: { lowDays: number };
  weight: { changePct: number | null };
  load: LoadTrend;
};

export type Insight = { id: string; finding: string; why: string; action: { label: string; href: string } };
const MAX = 3;

/** Every flag the week earned, most important first. The page shows the top three. */
export function candidates(f: WeekFacts): Insight[] {
  const out: Insight[] = [];
  const { sessions: s, fuel, sleep, recovery, weight, load } = f;
  if (weight.changePct !== null && weight.changePct < -1) out.push({ id: "weight", finding: `Weight fell ${Math.abs(weight.changePct)}% this week.`, why: "That is faster than a deficit should run, and it costs training quality.", action: { label: "Review fuel", href: "/nutrition" } });
  if (load.rampFlag && load.pctVsAvg !== null) out.push({ id: "load", finding: `Training load was up ${load.pctVsAvg}% on your recent weekly average.`, why: "Big jumps are where overuse injuries start.", action: { label: "Check the season plan", href: "/season" } });
  if (recovery.lowDays >= 3) out.push({ id: "recovery", finding: `${recovery.lowDays} of 7 days read amber or red for recovery.`, why: "Stacking tired days without an easy one drags the next block down.", action: { label: "See recovery", href: "/recovery" } });
  if (s.due >= 2 && s.done / s.due < 0.7) out.push({ id: "completion", finding: `You finished ${s.done} of ${s.due} planned sessions.`, why: "Missed sessions only help if the plan changes with them.", action: { label: "Plan next week", href: "/day/plan" } });
  if (sleep.nights >= 3 && sleep.avgHours !== null && sleep.avgHours < 7) out.push({ id: "sleep", finding: `Sleep averaged ${sleep.avgHours} h over ${sleep.nights} nights.`, why: "Sleep is where most of the adaptation happens.", action: { label: "See recovery", href: "/recovery" } });
  if (fuel.proteinLoggedDays >= 3 && fuel.proteinHitDays / fuel.proteinLoggedDays < 0.5) out.push({ id: "protein", finding: `Protein target hit on ${fuel.proteinHitDays} of ${fuel.proteinLoggedDays} logged days.`, why: "Short on protein, recovery from hard sessions is slower.", action: { label: "Open nutrition", href: "/nutrition" } });
  if (fuel.loggedDays < 4) out.push({ id: "logging", finding: `Food was logged on ${fuel.loggedDays} of 7 days.`, why: "Too few days to tell whether you are fuelling the work.", action: { label: "Log food", href: "/nutrition/log" } });
  if (out.length === 0 && s.due >= 2) out.push({ id: "solid", finding: `A solid week: ${s.done} of ${s.due} sessions done and nothing flagging.`, why: "Repeat it. Consistency is the plan.", action: { label: "Plan next week", href: "/day/plan" } });
  return out.slice(0, MAX);
}

/** Null when the week has nothing in it to review. */
export const hasData = (f: WeekFacts) => f.sessions.due > 0 || f.fuel.loggedDays > 0 || f.sleep.nights > 0;

export const weeklyInput = (f: WeekFacts, c: Insight[]) => ({ facts: f, insights: c.map((i) => ({ id: i.id, finding: i.finding, why: i.why })) });

export const WEEKLY_SYSTEM = `${SYSTEM_RULES} You are writing the weekly review. Reply as JSON: {"summary": string, "insights": [{"id": string, "finding": string, "why": string}]}. "summary" is one or two plain sentences on how the week went. Return one entry per INSIGHT given, same id, in the same order, never more. Reword "finding" and "why" in your own plain words (one sentence each, no markdown) but keep every number exactly as given and add none. Do not suggest actions; the app adds the button.`;

export const weeklyPrompt = (f: WeekFacts, c: Insight[]) => `APP DATA\n${JSON.stringify(weeklyInput(f, c))}`;

export type Written = { summary: string; insights: { id: string; finding: string; why: string }[] };

const nums = (t: string) => t.match(/\d+(?:\.\d+)?/g) ?? [];
const clean = (t: unknown, max: number) => (typeof t === "string" ? t.replace(/[*_`#]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Reads the model's JSON, keeping only what is safe: known ids, no new numbers. Anything else falls back to the app's wording. */
export function parseWeekly(raw: string, f: WeekFacts, c: Insight[]): Written | null {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  let j: { summary?: unknown; insights?: unknown };
  try {
    j = JSON.parse(text);
  } catch {
    return null;
  }
  const allowed = new Set(nums(JSON.stringify(weeklyInput(f, c))));
  const ok = (t: string, set = allowed) => t.length > 0 && nums(t).every((n) => set.has(n));
  const summary = clean(j.summary, 300);
  const by = new Map<string, { finding: string; why: string }>();
  if (Array.isArray(j.insights)) for (const x of j.insights as { id?: unknown; finding?: unknown; why?: unknown }[]) if (typeof x?.id === "string") by.set(x.id, { finding: clean(x.finding, 200), why: clean(x.why, 200) });
  return {
    summary: ok(summary) ? summary : "",
    insights: c.map((i) => {
      const w = by.get(i.id);
      // An insight's text may only use that insight's own numbers (plus the session counts in the facts for context).
      const own = new Set(nums(`${i.finding} ${i.why}`));
      return { id: i.id, finding: w && ok(w.finding, own) ? w.finding : i.finding, why: w && ok(w.why, own) ? w.why : i.why };
    }),
  };
}

/** The app's own one-line summary, used when the model's is missing or unsafe. */
export function plainSummary(f: WeekFacts): string {
  const s = f.sessions;
  const bits = [s.due ? `${s.done} of ${s.due} sessions done` : "No sessions planned", f.fuel.loggedDays ? `food logged ${f.fuel.loggedDays} of 7 days` : "no food logged"];
  return `${bits.join(", ")}.`;
}

export { reviewWeek, loadTrend };
