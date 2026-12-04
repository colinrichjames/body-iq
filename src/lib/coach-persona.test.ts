import { describe, expect, it } from "vitest";
import { cleanCoachName, coachPersona, isCoachAvatar } from "./coach-persona";

describe("coach persona", () => {
  it("falls back to the defaults", () => {
    expect(coachPersona(null)).toEqual({ name: "Swole Mate", avatar: "💪" });
    expect(coachPersona({ coach_name: "  ", coach_avatar: "nope" })).toEqual({ name: "Swole Mate", avatar: "💪" });
  });
  it("uses what was chosen", () => {
    expect(coachPersona({ coach_name: "Atlas", coach_avatar: "🦁" })).toEqual({ name: "Atlas", avatar: "🦁" });
  });
  it("cleans and limits the name", () => {
    expect(cleanCoachName("  Big   Mike ")).toBe("Big Mike");
    expect(cleanCoachName("x".repeat(40))).toHaveLength(24);
  });
  it("only accepts listed avatars", () => {
    expect(isCoachAvatar("🧠")).toBe(true);
    expect(isCoachAvatar("<script>")).toBe(false);
  });
});
