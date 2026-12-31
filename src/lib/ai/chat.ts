import type { Packet } from "./context";
import { SYSTEM_RULES, packetText } from "./context";
import type { AiResult } from "./run";

/** Swole Mate chat on Gemini. Text only: any change goes through the app's own parser and confirm cards. */

export const CHAT_SYSTEM = `${SYSTEM_RULES} Reply as JSON: {"answer": string, "command": string|null}. "answer" is 1 to 4 short sentences, plain text, no markdown. "command" is null unless the athlete asked to change something (add or move or skip a workout, log a meal or water, a check-in). Then it is one short imperative sentence in plain words, for example "move Thursday's ride to Friday" or "log 2 eggs for breakfast", using only days, sessions and foods the athlete named. Never say a change is done; the app will show a card to confirm.`;

export function chatPrompt(question: string, packet: Packet): string {
  return `${packetText(packet)}\n\nATHLETE QUESTION: ${question.replace(/\s+/g, " ").trim().slice(0, 400)}`;
}

export type ChatParts = { answer: string; command: string | null };

/** Reads the model's JSON. If it sent plain text instead, that text is the answer. */
export function parseChat(raw: string): ChatParts | null {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  let answer = "";
  let command: string | null = null;
  try {
    const j = JSON.parse(text) as { answer?: unknown; command?: unknown };
    if (typeof j.answer === "string") answer = j.answer;
    if (typeof j.command === "string" && j.command.trim()) command = j.command.trim();
  } catch {
    answer = text;
  }
  answer = answer.replace(/[*_`#]/g, "").replace(/\s+/g, " ").trim().slice(0, 700);
  if (!answer) return null;
  return { answer, command: command ? command.slice(0, 160) : null };
}

export type ReplyLike = { text: string; actions?: unknown[]; lines?: string[]; suggestions?: string[]; links?: { label: string; href: string }[]; focus?: unknown; ai?: boolean };

/**
 * Asks the model, then (for a change request) runs the model's command through the deterministic coach so it becomes a
 * proposal card or nothing. The model never writes. Returns null when there is no usable AI answer.
 */
export async function aiReply<R extends ReplyLike>(d: { question: string; packet: Packet; run: (system: string, prompt: string) => Promise<AiResult>; propose: (command: string) => Promise<R> }): Promise<R | null> {
  const r = await d.run(CHAT_SYSTEM, chatPrompt(d.question, d.packet));
  if (!r.ok) return null;
  const parts = parseChat(r.text);
  if (!parts) return null;
  if (parts.command) {
    try {
      const p = await d.propose(parts.command);
      if (p.actions?.length) return { ...p, text: `${parts.answer} Nothing happens until you confirm.`, ai: true };
    } catch {
      // a command the coach cannot turn into a card is just not offered
    }
  }
  return { text: parts.answer, ai: true } as unknown as R;
}
