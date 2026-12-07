"use server";

import { requireUser } from "@/lib/auth";
import type { Reply } from "@/lib/coach-chat";
import { getTimeZone, getToday } from "@/lib/today";
import { answerCoach, type AskCtx } from "./answer";

/** The hour of day (0-23) in the user's time zone, so a meal with no slot lands in the right one. */
function localHour(timeZone: string): number {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date()));
  return Number.isFinite(h) ? h : 12;
}

/**
 * Answers one message from the signed-in user. Reads answer from their data; requests to change something become
 * proposal cards that change nothing until confirmed (see confirm.ts). `ctx.focus` is what the conversation was just
 * about, so "it", "that" and "what about tomorrow?" resolve. A failure becomes an honest message, never a guess.
 */
export async function askCoach(text: string, ctx: AskCtx = {}): Promise<Reply> {
  const { supabase, userId } = await requireUser();
  try {
    return await answerCoach(supabase, userId, text, ctx, await getToday(), localHour(await getTimeZone()));
  } catch (e) {
    console.error("askCoach failed", e);
    return { text: "I couldn't load your data just now, so I won't guess. Try again in a moment." };
  }
}
