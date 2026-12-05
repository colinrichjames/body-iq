"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import type { ActionKind } from "@/lib/coach-actions";
import type { ActionCard, ActionStatus } from "@/lib/coach-chat";
import { getToday } from "@/lib/today";
import { applyEdits, type EditValues } from "@/lib/coach-build";
import { apply, revert } from "./exec";
import { downgradeCard, findDowngrade, offerText } from "./offers";

type Row = { id: string; kind: ActionKind; summary: string; params: Record<string, unknown>; status: ActionStatus; result: string | null; undo: Record<string, unknown> | null };
export type ActionResult = { ok: boolean; status: ActionStatus; message: string; /** The session this action created or changed, so the next "it" means that one. */ workoutId?: string; followUp?: { text: string; actions: ActionCard[] } };

async function load(id: string) {
  const ctx = await requireUser();
  const { data } = await ctx.supabase.from("coach_actions").select("id,kind,summary,params,status,result,undo").eq("id", id).maybeSingle<Row>();
  return { ...ctx, row: data };
}

/**
 * Confirms a proposed action. What runs is the proposal saved on the server, never what the client sends, and it is
 * validated again with the same rules as the screens. A failed action changes nothing and is logged as failed.
 */
export async function confirmAction(id: string, values?: EditValues): Promise<ActionResult> {
  const { supabase, userId, row } = await load(String(id));
  if (!row) return { ok: false, status: "failed", message: "I can't find that action any more." };
  if (row.status !== "proposed") return { ok: false, status: row.status, message: `That action is already ${row.status}.` };
  const now = new Date().toISOString();
  try {
    // Values changed on the card are validated and written into the saved proposal first; what runs is the saved proposal.
    let params = row.params;
    if (values && Object.keys(values).length) {
      const edited = applyEdits(row.kind, params, values);
      if ("error" in edited) return { ok: false, status: "proposed", message: edited.error };
      params = edited.params;
      await supabase.from("coach_actions").update({ params }).eq("id", row.id);
    }
    const out = await apply(supabase, userId, row.kind, params, await getToday());
    await supabase.from("coach_actions").update({ status: "applied", result: out.message, undo: out.undo, resolved_at: now }).eq("id", row.id);
    revalidatePath("/", "layout");
    // A poor check-in with a hard session waiting: offer to make it easier (a new card; nothing changes until confirmed).
    let followUp: ActionResult["followUp"];
    if (row.kind === "checkin") {
      try {
        const down = await findDowngrade(supabase, await getToday());
        const card = down ? await downgradeCard(supabase, down) : null;
        if (down && card) followUp = { text: offerText(down), actions: [card] };
      } catch {
        // the offer is optional; the check-in itself is saved
      }
    }
    return { ok: true, status: "applied", message: out.message, followUp, workoutId: typeof out.undo?.id === "string" && ["add_workout", "reschedule", "swap_sport", "skip", "complete"].includes(row.kind) ? out.undo.id : undefined };
  } catch (e) {
    const message = e instanceof Error ? e.message : "That didn't work.";
    await supabase.from("coach_actions").update({ status: "failed", result: message, resolved_at: now }).eq("id", row.id);
    return { ok: false, status: "failed", message: `${message} Nothing was changed.` };
  }
}

export async function dismissAction(id: string): Promise<ActionResult> {
  const { supabase, row } = await load(String(id));
  if (!row || row.status !== "proposed") return { ok: false, status: row?.status ?? "failed", message: "That action can't be dismissed." };
  await supabase.from("coach_actions").update({ status: "dismissed", resolved_at: new Date().toISOString() }).eq("id", row.id);
  return { ok: true, status: "dismissed", message: "Dismissed. Nothing changed." };
}

export async function undoAction(id: string): Promise<ActionResult> {
  const { supabase, userId, row } = await load(String(id));
  if (!row || row.status !== "applied" || !row.undo) return { ok: false, status: row?.status ?? "failed", message: "That action can't be undone." };
  try {
    const message = await revert(supabase, userId, row.kind, row.undo);
    await supabase.from("coach_actions").update({ status: "undone", resolved_at: new Date().toISOString() }).eq("id", row.id);
    revalidatePath("/", "layout");
    return { ok: true, status: "undone", message: `Undone. ${message}` };
  } catch (e) {
    return { ok: false, status: "applied", message: `${e instanceof Error ? e.message : "Couldn't undo."} It's still applied.` };
  }
}
