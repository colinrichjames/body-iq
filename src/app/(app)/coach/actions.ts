"use server";

import { requireUser } from "@/lib/auth";
import { unknownReply, type Reply } from "@/lib/coach-chat";
import { aiReply } from "@/lib/ai/chat";
import { FEATURE_SECTIONS } from "@/lib/ai/context";
import { loadPacket } from "@/lib/ai/context-data";
import { runAi } from "@/lib/ai/run";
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
    const today = await getToday();
    const hour = localHour(await getTimeZone());
    // The rule-based coach goes first: it knows the app's own questions and it builds the confirm cards.
    const reply = await answerCoach(supabase, userId, text, ctx, today, hour);
    if (reply.text !== unknownReply().text) return reply;
    // Only an open-ended question the coach could not answer goes to the model, with just the data the chat may see.
    const ai = await aiReply({
      question: text,
      packet: await loadPacket(supabase, userId, today, FEATURE_SECTIONS.chat),
      run: (system, prompt) => runAi({ supabase, userId, feature: "chat", system, prompt, json: true, maxOutputTokens: 400 }),
      // A change the model suggests is parsed by the same coach, so it becomes a proposal card or nothing.
      propose: (command) => answerCoach(supabase, userId, command, ctx, today, hour),
    }).catch(() => null);
    return ai ?? reply;
  } catch (e) {
    console.error("askCoach failed", e);
    return { text: "I couldn't load your data just now, so I won't guess. Try again in a moment." };
  }
}
