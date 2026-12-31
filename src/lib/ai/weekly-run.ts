import type { SupabaseClient } from "@supabase/supabase-js";
import { cachedAi, runAi } from "./run";
import { candidates, hasData, parseWeekly, plainSummary, WEEKLY_SYSTEM, weeklyInput, weeklyPrompt, type Insight } from "./weekly";
import { loadWeekFacts } from "./weekly-data";
import type { WeekFacts } from "./weekly";

export type WeeklyView = { facts: WeekFacts; summary: string; insights: Insight[]; ai: boolean };

/** The review for the last full week. Gemini Pro words it once per set of facts (cached); without it the app's wording is used. */
export async function loadWeeklyReview(db: SupabaseClient, userId: string, today: string): Promise<WeeklyView | null> {
  const facts = await loadWeekFacts(db, userId, today);
  if (!hasData(facts)) return null;
  const cands = candidates(facts);
  const base: WeeklyView = { facts, summary: plainSummary(facts), insights: cands, ai: false };
  if (cands.length === 0) return base;
  try {
    const out = await cachedAi({ supabase: db, userId, key: `weekly_review:${facts.week.start}`, input: weeklyInput(facts, cands), make: () => runAi({ supabase: db, userId, feature: "weekly_review", tier: "pro", system: WEEKLY_SYSTEM, prompt: weeklyPrompt(facts, cands), json: true, maxOutputTokens: 700 }) });
    const w = out ? parseWeekly(out.text, facts, cands) : null;
    if (!w) return base;
    return { facts, summary: w.summary || base.summary, ai: true, insights: cands.map((c) => ({ ...c, ...(w.insights.find((i) => i.id === c.id) ?? {}) })) };
  } catch {
    return base;
  }
}
