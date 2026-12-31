"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { dbError } from "@/lib/db-error";
import { flash } from "@/lib/flash";

/** The AI switch. Off means no model call is ever made; every card falls back to the deterministic version. */
export async function setAiEnabled(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const on = formData.get("ai_enabled") === "on";
  const { error } = await supabase.from("profiles").update({ ai_enabled: on }).eq("id", userId);
  if (error) redirect(flash("/settings/ai", dbError(error, true)));
  revalidatePath("/", "layout");
  redirect(flash("/settings/ai", on ? "AI features are on." : "AI features are off. Swole works the same without them."));
}
