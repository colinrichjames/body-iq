import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Swole Mate is on for everyone: the floating chat button, the Coach screen and the coach links. This used to read a
 * "beta coach" switch on the profile. The switch is gone, and the column stays in the table, unused.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function betaCoachOn(_supabase: SupabaseClient, _userId: string): Promise<boolean> {
  return true;
}
