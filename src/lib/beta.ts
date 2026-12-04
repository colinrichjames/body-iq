import type { SupabaseClient } from "@supabase/supabase-js";

/** Whether the user has turned on the beta coach (Profile > Beta features). Off by default, and off if the lookup fails. */
export async function betaCoachOn(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await supabase.from("profiles").select("beta_coach").eq("id", userId).maybeSingle<{ beta_coach: boolean | null }>();
  return data?.beta_coach === true;
}
