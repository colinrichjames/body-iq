"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { cleanCoachName, isCoachAvatar } from "@/lib/coach-persona";

/** Saves the coach's name and avatar. An empty name goes back to the default. */
export async function saveCoachPersona(name: string, avatar: string): Promise<{ error: string | null }> {
  const { supabase, userId } = await requireUser();
  const clean = cleanCoachName(name);
  if (!isCoachAvatar(avatar)) return { error: "Pick one of the avatars." };
  const { error } = await supabase.from("profiles").upsert({ id: userId, coach_name: clean || null, coach_avatar: avatar }, { onConflict: "id" });
  if (error) return { error: "Couldn't save that. Try again." };
  revalidatePath("/", "layout");
  return { error: null };
}
