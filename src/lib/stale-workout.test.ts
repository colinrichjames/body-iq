import { describe, expect, it } from "vitest";
import { AUTO_NOTE, STALE_MS, autoClosePlan, isStale } from "./stale-workout";
import { isIdleLong } from "./active-workout";
import type { WorkoutProgress } from "./types";

const at = "2026-12-14T22:00:00.000Z";
const t0 = Date.parse(at);
const prog = (o: Partial<WorkoutProgress> = {}) => ({ stepIndex: 0, blockIndex: 0, elapsedMs: 0, updatedAt: at, ...o }) as WorkoutProgress;

describe("isStale", () => {
  it("is false just under 3 hours and true at 3 hours", () => {
    expect(isStale(prog(), t0 + STALE_MS - 1)).toBe(false);
    expect(isStale(prog(), t0 + STALE_MS)).toBe(true);
  });
  it("ignores missing or unreadable progress", () => {
    expect(isStale(null, t0 + 10 * STALE_MS)).toBe(false);
    expect(isStale(prog({ updatedAt: "nope" }), t0 + 10 * STALE_MS)).toBe(false);
  });
});

describe("autoClosePlan", () => {
  it("completes a workout with logged sets at the last save, using worked time", () => {
    const r = autoClosePlan(prog({ elapsedMs: 47 * 60_000 + 20_000 }), 12, null);
    expect(r.kind).toBe("complete");
    if (r.kind !== "complete") return;
    expect(r.patch.status).toBe("completed");
    expect(r.patch.progress).toBeNull();
    expect(r.patch.completed_at).toBe(at);
    expect(r.patch.actual_duration_min).toBe(47);
    expect(r.patch.notes).toBe(AUTO_NOTE);
  });
  it("keeps notes the user already wrote", () => {
    const r = autoClosePlan(prog({ elapsedMs: 30 * 60_000 }), 3, "Felt strong");
    expect(r.kind === "complete" && r.patch.notes).toBe("Felt strong");
  });
  it("completes on 10+ minutes or finished blocks even with no sets", () => {
    expect(autoClosePlan(prog({ elapsedMs: 10 * 60_000 }), 0, null).kind).toBe("complete");
    const b = [{ name: "Run", done: true }] as unknown as WorkoutProgress["blocks"];
    const r = autoClosePlan(prog({ blocks: b }), 0, null);
    expect(r.kind === "complete" && r.patch.block_results).toEqual(b);
  });
  it("puts a barely-started workout back to planned", () => {
    const r = autoClosePlan(prog({ elapsedMs: 9 * 60_000 }), 0, null);
    expect(r).toEqual({ kind: "reset", patch: { status: "planned", progress: null } });
  });
  it("caps a runaway duration at 12 hours", () => {
    const r = autoClosePlan(prog({ elapsedMs: 902 * 60_000 }), 5, null);
    expect(r.kind === "complete" && r.patch.actual_duration_min).toBe(720);
  });
});

describe("banner idle window", () => {
  it("clears at 3 hours", () => {
    expect(isIdleLong(1000, 1000 + STALE_MS - 1)).toBe(false);
    expect(isIdleLong(1000, 1000 + STALE_MS)).toBe(true);
  });
});
