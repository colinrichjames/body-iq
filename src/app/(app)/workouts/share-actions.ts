"use server";

import { requireUser } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Makes (or reuses) the private link for one of your workouts. Anyone with the link can view the plan, nothing else. */
export async function shareLinkFor(workoutId: string): Promise<{ path?: string; error?: string }> {
  if (!UUID.test(workoutId)) return { error: "Not a workout." };
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("workouts").select("id,share_token").eq("id", workoutId).maybeSingle<{ id: string; share_token: string | null }>();
  if (error || !data) return { error: "Couldn't find that workout." };
  let token = data.share_token;
  if (!token) {
    token = crypto.randomUUID();
    const { error: upErr } = await supabase.from("workouts").update({ share_token: token }).eq("id", workoutId);
    if (upErr) return { error: "Couldn't make a link." };
  }
  return { path: `/w/${token}` };
}
