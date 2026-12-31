"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isIsoDate } from "@/lib/dates";
import { dbError } from "@/lib/db-error";
import { flash } from "@/lib/flash";
import { sanitizeOptions, type ShareOptions } from "@/lib/share-card";
import { snapshotFor } from "@/lib/share-data";
import { getToday } from "@/lib/today";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const s = (v: FormDataEntryValue | null, max = 60) => String(v ?? "").trim().slice(0, max);
const done = (message?: string): never => {
  revalidatePath("/", "layout");
  redirect(message ? flash("/day/share", message) : "/day/share");
};

/** Only an explicit "on" turns a switch on. Anything missing is off. */
const optionsFrom = (f: FormData): ShareOptions => sanitizeOptions(Object.fromEntries((["weight", "bodyFat", "food", "pantry", "grocery", "work"] as const).map((k) => [k, f.get(k) === "on"])));

export async function createShare(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const kind = s(formData.get("kind"), 5);
  const day = s(formData.get("day"), 10);
  if ((kind !== "day" && kind !== "week") || !isIsoDate(day)) return done("Pick a day or week to share.");
  const options = optionsFrom(formData);
  const { card, anchor } = await snapshotFor(supabase, userId, kind, day, options, await getToday());
  const { error } = await supabase.from("shares").insert({ user_id: userId, kind, anchor, options, snapshot: card });
  if (error) return done(dbError(error, true));
  return done("Link made. Anyone with it can see only what is ticked.");
}

/** Rebuilds the snapshot from today's plan, with the switches as set now. */
export async function refreshShare(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const id = s(formData.get("id"));
  if (!UUID.test(id)) return done();
  const { data: row } = await supabase.from("shares").select("kind,anchor").eq("id", id).maybeSingle<{ kind: "day" | "week"; anchor: string }>();
  if (!row) return done("That link is gone.");
  const options = optionsFrom(formData);
  const { card } = await snapshotFor(supabase, userId, row.kind, row.anchor, options, await getToday());
  const { error } = await supabase.from("shares").update({ options, snapshot: card, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return done(dbError(error, true));
  return done("Link updated.");
}

/** Revoking deletes the row, so the link stops working at once. */
export async function revokeShare(formData: FormData) {
  const { supabase } = await requireUser();
  const id = s(formData.get("id"));
  if (UUID.test(id)) await supabase.from("shares").delete().eq("id", id);
  return done("Link stopped. It no longer opens.");
}

/** Stops sharing a single workout link. */
export async function revokeWorkoutShare(formData: FormData) {
  const { supabase } = await requireUser();
  const id = s(formData.get("id"));
  if (UUID.test(id)) await supabase.from("workouts").update({ share_token: null }).eq("id", id);
  return done("Workout link stopped.");
}
