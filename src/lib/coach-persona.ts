/** The coach's name and avatar, which the user picks. Pure helpers shared by the screens and the save action. */

export const DEFAULT_COACH_NAME = "Swole Mate";
export const DEFAULT_COACH_AVATAR = "💪";
/** "initial" shows the first letter of the name instead of an emoji. */
export const COACH_AVATARS = ["💪", "🦾", "🧠", "🔥", "⚡", "🦁", "🐺", "🦅", "🐻", "🏔️", "🧘", "🤖", "initial"] as const;

export type CoachPersona = { name: string; avatar: string };

export function cleanCoachName(raw: unknown): string {
  return String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 24);
}

export function isCoachAvatar(v: unknown): v is string {
  return typeof v === "string" && (COACH_AVATARS as readonly string[]).includes(v);
}

/** Fills in the defaults for anything not set (or not valid). */
export function coachPersona(row: { coach_name?: string | null; coach_avatar?: string | null } | null | undefined): CoachPersona {
  return { name: cleanCoachName(row?.coach_name) || DEFAULT_COACH_NAME, avatar: isCoachAvatar(row?.coach_avatar) ? row!.coach_avatar! : DEFAULT_COACH_AVATAR };
}
