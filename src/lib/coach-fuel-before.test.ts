import { describe, expect, it } from "vitest";
import { parseIntent } from "./coach-chat";

describe("fuel_before intent", () => {
  it("catches questions about eating before a session", () => {
    for (const q of ["What can I eat before my ride?", "what should I eat before my long run", "What do I have before training?", "pre-workout snack to eat before the gym"]) expect(parseIntent(q).kind).toBe("fuel_before");
  });
  it("leaves the existing fuel questions alone", () => {
    expect(parseIntent("What should I eat after a long run?").kind).toBe("fuel_after");
    expect(parseIntent("How much protein do I have left?").kind).toBe("fuel_left");
    expect(parseIntent("What's today's workout?").kind).toBe("today");
  });
});
