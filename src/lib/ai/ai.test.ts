import { describe, expect, it, vi } from "vitest";
import { aiConfig, callGemini, checkGemini, DEFAULT_FAST, DEFAULT_PRO } from "./gemini";
import { buildPacket, packetText, SYSTEM_RULES } from "./context";
import { cachedAi, cooldown, hashOf, runAi } from "./run";

const okBody = { candidates: [{ content: { parts: [{ text: " Hello " }] } }], usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 3 } };
const res = (status: number, body: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
const noWait = async () => {};

describe("aiConfig", () => {
  it("reads the key and model names from the environment, with defaults", () => {
    expect(aiConfig({})).toEqual({ key: null, fast: DEFAULT_FAST, pro: DEFAULT_PRO, dailyCap: 150 });
    expect(aiConfig({ GEMINI_API_KEY: " k ", GEMINI_MODEL_FAST: "f", GEMINI_MODEL_PRO: "p", AI_DAILY_CALL_CAP: "20" })).toEqual({ key: "k", fast: "f", pro: "p", dailyCap: 20 });
  });
});

describe("callGemini", () => {
  it("returns text and token usage, and sends the key in a header, not the URL", async () => {
    const f = vi.fn(async () => res(200, okBody));
    const r = await callGemini({ key: "secret", model: "m", prompt: "hi" }, { fetchImpl: f as never, sleep: noWait });
    expect(r).toMatchObject({ ok: true, text: "Hello", usage: { inputTokens: 12, outputTokens: 3 } });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("secret");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("secret");
  });
  it("fails fast with no key and never calls the network", async () => {
    const f = vi.fn();
    expect(await callGemini({ key: null, model: "m", prompt: "x" }, { fetchImpl: f as never })).toMatchObject({ ok: false, reason: "missing_key" });
    expect(f).not.toHaveBeenCalled();
  });
  it("retries 429 and 5xx at most twice, then gives up", async () => {
    const f = vi.fn(async () => res(429));
    const r = await callGemini({ key: "k", model: "m", prompt: "x" }, { fetchImpl: f as never, sleep: noWait });
    expect(f).toHaveBeenCalledTimes(3);
    expect(r).toMatchObject({ ok: false, reason: "quota" });
  });
  it("recovers when a retry succeeds", async () => {
    const f = vi.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(200, okBody));
    expect(await callGemini({ key: "k", model: "m", prompt: "x" }, { fetchImpl: f as never, sleep: noWait })).toMatchObject({ ok: true });
  });
  it("does not retry a rejected key or a missing model", async () => {
    const f = vi.fn(async () => res(403));
    expect(await callGemini({ key: "k", model: "m", prompt: "x" }, { fetchImpl: f as never, sleep: noWait })).toMatchObject({ reason: "key_rejected" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(await callGemini({ key: "k", model: "m", prompt: "x" }, { fetchImpl: (async () => res(404)) as never })).toMatchObject({ reason: "model_not_found" });
  });
  it("turns a network error and an empty reply into a failure, not a throw", async () => {
    expect(await callGemini({ key: "k", model: "m", prompt: "x", retries: 0 }, { fetchImpl: (async () => { throw new Error("boom"); }) as never })).toMatchObject({ ok: false, reason: "error" });
    expect(await callGemini({ key: "k", model: "m", prompt: "x" }, { fetchImpl: (async () => res(200, { candidates: [] })) as never })).toMatchObject({ ok: false });
  });
  it("never puts the key in a failure", async () => {
    const r = await callGemini({ key: "topsecret", model: "m", prompt: "x" }, { fetchImpl: (async () => res(500)) as never, sleep: noWait });
    expect(JSON.stringify(r)).not.toContain("topsecret");
  });
});

describe("checkGemini", () => {
  const cfg = { key: "k", fast: "m", pro: "p", dailyCap: 10 };
  it("reports missing, connected and error states", async () => {
    expect((await checkGemini({ ...cfg, key: null })).state).toBe("missing");
    expect((await checkGemini(cfg, { fetchImpl: (async () => res(200)) as never })).state).toBe("connected");
    expect((await checkGemini(cfg, { fetchImpl: (async () => res(429)) as never })).state).toBe("connected");
    const bad = await checkGemini(cfg, { fetchImpl: (async () => res(403)) as never });
    expect(bad.state).toBe("error");
    expect(bad.detail).not.toContain("k\"");
    expect((await checkGemini(cfg, { fetchImpl: (async () => res(404)) as never })).detail).toContain("model");
    expect((await checkGemini(cfg, { fetchImpl: (async () => { throw new Error("x"); }) as never })).state).toBe("error");
  });
});

// A tiny stand-in for the Supabase client: one profile row, a usage count, an insert log and a cache row.
function fakeDb(opts: { enabled?: boolean; count?: number; cache?: { input_hash: string; output: string } | null } = {}) {
  const inserts: unknown[] = [];
  const upserts: unknown[] = [];
  const table = (name: string) => {
    const q: Record<string, unknown> = {};
    const chain = () => q;
    Object.assign(q, {
      select: (_c?: string, o?: { head?: boolean }) => {
        if (name === "ai_usage" && o?.head) return Object.assign(Promise.resolve({ count: opts.count ?? 0 }), { eq: () => ({ gte: async () => ({ count: opts.count ?? 0 }) }) });
        return q;
      },
      eq: chain,
      maybeSingle: async () => ({ data: name === "profiles" ? { ai_enabled: opts.enabled ?? true } : (opts.cache ?? null) }),
      insert: async (row: unknown) => void inserts.push(row),
      upsert: async (row: unknown) => void upserts.push(row),
    });
    return q;
  };
  return { db: { from: table } as never, inserts, upserts };
}

describe("runAi", () => {
  const cfg = { key: "k", fast: "fast", pro: "pro", dailyCap: 5 };
  it("falls back when the key is missing, the switch is off, the cap is hit or the cooldown is on", async () => {
    cooldown.clear();
    expect(await runAi({ supabase: fakeDb().db, userId: "u", feature: "chat", prompt: "x", cfg: { ...cfg, key: null } })).toEqual({ ok: false, reason: "missing_key" });
    expect(await runAi({ supabase: fakeDb({ enabled: false }).db, userId: "u", feature: "chat", prompt: "x", cfg })).toEqual({ ok: false, reason: "disabled" });
    expect(await runAi({ supabase: fakeDb({ count: 5 }).db, userId: "u", feature: "chat", prompt: "x", cfg })).toEqual({ ok: false, reason: "cap" });
    cooldown.set(60_000);
    expect(await runAi({ supabase: fakeDb().db, userId: "u", feature: "chat", prompt: "x", cfg })).toEqual({ ok: false, reason: "cooldown" });
    cooldown.clear();
  });
  it("logs a real call with model and tokens, and uses the pro model for pro tier", async () => {
    cooldown.clear();
    const g = vi.spyOn(globalThis, "fetch").mockResolvedValue(res(200, okBody));
    const d = fakeDb();
    const r = await runAi({ supabase: d.db, userId: "u", feature: "weekly_review", tier: "pro", prompt: "x", cfg });
    expect(r).toEqual({ ok: true, text: "Hello", model: "pro" });
    expect(d.inserts[0]).toMatchObject({ feature: "weekly_review", model: "pro", ok: true, input_tokens: 12, output_tokens: 3 });
    g.mockRestore();
  });
  it("starts a cooldown after a quota error", async () => {
    cooldown.clear();
    const g = vi.spyOn(globalThis, "fetch").mockResolvedValue(res(429));
    const r = await runAi({ supabase: fakeDb().db, userId: "u", feature: "chat", prompt: "x", cfg });
    expect(r).toEqual({ ok: false, reason: "quota" });
    expect(cooldown.active()).toBe(true);
    cooldown.clear();
    g.mockRestore();
  });
});

describe("cachedAi", () => {
  it("returns stored text without a model call when the data has not changed", async () => {
    const make = vi.fn();
    const out = await cachedAi({ supabase: fakeDb({ cache: { input_hash: hashOf({ a: 1 }), output: "stored" } }).db, userId: "u", key: "k", input: { a: 1 }, make });
    expect(out).toEqual({ text: "stored", cached: true });
    expect(make).not.toHaveBeenCalled();
  });
  it("regenerates and stores when the data changed", async () => {
    const d = fakeDb({ cache: { input_hash: "old", output: "stored" } });
    const out = await cachedAi({ supabase: d.db, userId: "u", key: "k", input: { a: 2 }, make: async () => ({ ok: true, text: "fresh", model: "m" }) });
    expect(out).toEqual({ text: "fresh", cached: false });
    expect(d.upserts).toHaveLength(1);
  });
  it("returns null when the model fails, so the caller shows its own card", async () => {
    expect(await cachedAi({ supabase: fakeDb().db, userId: "u", key: "k", input: 1, make: async () => ({ ok: false, reason: "error" }) })).toBeNull();
  });
});

describe("context packet", () => {
  it("includes only the requested sections and names what is missing", () => {
    const p = buildPacket({ now: { date: "2026-12-30", time: "21:00", timeZone: "America/Los_Angeles" }, pantry: [{ name: "Rice", qty: 2, status: "in_stock", useSoon: false }] }, ["now", "week"]);
    expect(p.now).toBeDefined();
    expect(p.pantry).toBeUndefined();
    expect(p.missing).toEqual(["week"]);
    expect(packetText(p)).toContain("NOT AVAILABLE: week");
  });
  it("caps long lists and puts use-soon food first", () => {
    const pantry = Array.from({ length: 100 }, (_, i) => ({ name: `Food ${i}`, qty: 1, status: "in_stock", useSoon: i === 99 }));
    const p = buildPacket({ pantry }, ["pantry"]);
    const list = p.pantry as { name: string }[];
    expect(list).toHaveLength(60);
    expect(list[0].name).toBe("Food 99");
  });
  it("carries rules that forbid inventing data and silent writes", () => {
    expect(SYSTEM_RULES).toMatch(/Never invent/);
    expect(SYSTEM_RULES).toMatch(/cannot change anything/);
  });
});

import { summarizeUsage } from "./usage";
describe("summarizeUsage", () => {
  it("adds calls, failures and tokens per feature and model", () => {
    const rows = [
      { feature: "chat", model: "f", ok: true, input_tokens: 100, output_tokens: 20 },
      { feature: "chat", model: "f", ok: false, input_tokens: 0, output_tokens: 0 },
      { feature: "weekly_review", model: "p", ok: true, input_tokens: 900, output_tokens: 300 },
    ];
    expect(summarizeUsage(rows)).toEqual([
      { feature: "chat", model: "f", calls: 2, failed: 1, input: 100, output: 20 },
      { feature: "weekly_review", model: "p", calls: 1, failed: 0, input: 900, output: 300 },
    ]);
  });
});
