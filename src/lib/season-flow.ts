import type { SupabaseClient } from "@supabase/supabase-js";
import { flash } from "./flash";
import { applySeason, diffSeason, isStale, loadSeasonContext, proposeSeason } from "./season-data";
import { withUndo } from "./trash";

/**
 * Where to send the user after a race or preference change. Never regenerates silently: with "ask" (the default)
 * the preview opens; with "auto" the plan is rebuilt at once and the Undo banner appears.
 */
export async function routeAfterChange(supabase: SupabaseClient, userId: string, today: string, why: "race" | "prefs", base: string): Promise<string> {
  const ctx = await loadSeasonContext(supabase, userId, today);
  if (!isStale(ctx)) return base;
  if (ctx.prefs.rebuild !== "auto") return `/season/preview?why=${why}`;
  const plan = proposeSeason(ctx);
  const diff = diffSeason(ctx, plan);
  const res = await applySeason(supabase, userId, ctx, plan);
  if (res.error) return flash(base, res.error);
  return withUndo(flash(base, `Season plan updated: ${diff.added} added, ${diff.moved} moved, ${diff.removed} removed.`), res.undo, "Season plan");
}
