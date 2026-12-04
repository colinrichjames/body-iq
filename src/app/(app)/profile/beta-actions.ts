"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";

/** Turns the beta coach on or off. */
export async function setBetaCoach(on: boolean): Promise<{ error: string | null }> {
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("profiles").upsert({ id: userId, beta_coach: on === true }, { onConflict: "id" });
  if (error) return { error: "Couldn't save that. Try again." };
  revalidatePath("/", "layout");
  return { error: null };
}
