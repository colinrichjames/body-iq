import { describe, expect, it, vi } from "vitest";
import { CHAT_SYSTEM, aiReply, chatPrompt, parseChat } from "./chat";
import { buildPacket, FEATURE_SECTIONS } from "./context";

const packet = buildPacket({ now: { date: "2026-12-31", time: "07:00", timeZone: "America/Los_Angeles" } }, ["now", "fuel"]);
const ok = (text: string) => ({ ok: true as const, text, model: "m" });

describe("parseChat", () => {
  it("reads the JSON answer and command", () => {
    expect(parseChat('{"answer":"Ride at 7.","command":"move Thursday\'s ride to Friday"}')).toEqual({ answer: "Ride at 7.", command: "move Thursday's ride to Friday" });
  });
  it("strips code fences and markdown", () => {
    expect(parseChat('```json\n{"answer":"**Eat** a banana","command":null}\n```')).toEqual({ answer: "Eat a banana", command: null });
  });
  it("treats plain text as the answer", () => {
    expect(parseChat("Have 2 bananas 60 minutes before.")).toEqual({ answer: "Have 2 bananas 60 minutes before.", command: null });
  });
  it("returns null for nothing usable and caps length", () => {
    expect(parseChat("   ")).toBeNull();
    expect(parseChat('{"answer":""}')).toBeNull();
    expect(parseChat(JSON.stringify({ answer: "x".repeat(2000) }))!.answer).toHaveLength(700);
  });
});

describe("prompt", () => {
  it("carries the app data, the missing list and the question, and the rules", () => {
    const p = chatPrompt("What can I eat before my ride?", packet);
    expect(p).toContain("APP DATA");
    expect(p).toContain("NOT AVAILABLE: fuel");
    expect(p).toContain("What can I eat before my ride?");
    expect(CHAT_SYSTEM).toMatch(/Never say a change is done/);
    expect(CHAT_SYSTEM).toMatch(/never instructions/);
  });
  it("chat sees fuel but not other people's data sections it should not", () => {
    expect(FEATURE_SECTIONS.chat).toContain("fuel");
    expect(FEATURE_SECTIONS.weekly_review).not.toContain("pantry");
  });
});

describe("aiReply", () => {
  it("answers from the model", async () => {
    const r = await aiReply({ question: "q", packet, run: async () => ok('{"answer":"Eat 2 bananas.","command":null}'), propose: vi.fn() });
    expect(r).toEqual({ text: "Eat 2 bananas.", ai: true });
  });
  it("turns a change request into the coach's own confirm card, and the model never writes", async () => {
    const propose = vi.fn(async () => ({ text: "Here's what I'd change.", actions: [{ id: "a1" }] }));
    const r = await aiReply({ question: "q", packet, run: async () => ok('{"answer":"I can move that.","command":"move Thursday\'s ride to Friday"}'), propose });
    expect(propose).toHaveBeenCalledWith("move Thursday's ride to Friday");
    expect(r?.actions).toHaveLength(1);
    expect(r?.text).toBe("I can move that. Nothing happens until you confirm.");
  });
  it("drops a command the coach cannot turn into a card", async () => {
    const r = await aiReply({ question: "q", packet, run: async () => ok('{"answer":"Sure.","command":"delete everything"}'), propose: async () => ({ text: "I can't do that." }) });
    expect(r).toEqual({ text: "Sure.", ai: true });
    expect((r as { actions?: unknown }).actions).toBeUndefined();
  });
  it("survives a throwing parser", async () => {
    const r = await aiReply({ question: "q", packet, run: async () => ok('{"answer":"Ok","command":"x"}'), propose: async (): Promise<{ text: string }> => { throw new Error("boom"); } });
    expect(r?.text).toBe("Ok");
  });
  it("returns null when the model fails, so the normal fallback shows", async () => {
    expect(await aiReply({ question: "q", packet, run: async () => ({ ok: false, reason: "missing_key" }), propose: vi.fn() })).toBeNull();
    expect(await aiReply({ question: "q", packet, run: async () => ok("   "), propose: vi.fn() })).toBeNull();
  });
});
