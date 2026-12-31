import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { aiConfig, callGemini, type AiConfig, type CallResult, type FailReason, type Tier } from "./gemini";

/** What a caller gets back: the text, or the reason there isn't any. Callers always have a deterministic fallback. */
export type AiResult = { ok: true; text: string; model: string } | { ok: false; reason: FailReason | "disabled" | "cap" | "cooldown" };

export const FEATURES = ["chat", "daily_card", "weekly_review", "plan_review", "status"] as const;
export type Feature = (typeof FEATURES)[number];

let blockedUntil = 0;
/** After a quota error, stop calling for a minute so a burst cannot keep hammering a limited key. */
export const cooldown = { set: (ms: number, now = Date.now()) => void (blockedUntil = now + ms), active: (now = Date.now()) => now < blockedUntil, clear: () => void (blockedUntil = 0) };

export async function logUsage(supabase: SupabaseClient, userId: string, feature: Feature, r: CallResult): Promise<void> {
  await supabase.from("ai_usage").insert({ user_id: userId, feature, model: r.model, ok: r.ok, status: r.ok ? "ok" : r.reason, input_tokens: r.ok ? r.usage.inputTokens : 0, output_tokens: r.ok ? r.usage.outputTokens : 0, latency_ms: r.latencyMs });
}

export async function aiEnabled(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await supabase.from("profiles").select("ai_enabled").eq("id", userId).maybeSingle<{ ai_enabled: boolean | null }>();
  return data?.ai_enabled !== false;
}

/** Calls made today (UTC day) by this user, for the hard daily cap. */
export async function callsToday(supabase: SupabaseClient, userId: string, now = new Date()): Promise<number> {
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const { count } = await supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since);
  return count ?? 0;
}

export type RunInput = { supabase: SupabaseClient; userId: string; feature: Feature; tier?: Tier; system?: string; prompt: string; json?: boolean; maxOutputTokens?: number; cfg?: AiConfig };

/** The one door to the model. Checks the switch, the key, the cap and the cooldown; logs every real call. Never throws. */
export async function runAi(i: RunInput): Promise<AiResult> {
  const cfg = i.cfg ?? aiConfig();
  if (!cfg.key) return { ok: false, reason: "missing_key" };
  if (!(await aiEnabled(i.supabase, i.userId))) return { ok: false, reason: "disabled" };
  if (cooldown.active()) return { ok: false, reason: "cooldown" };
  if ((await callsToday(i.supabase, i.userId)) >= cfg.dailyCap) return { ok: false, reason: "cap" };
  const r = await callGemini({ key: cfg.key, model: i.tier === "pro" ? cfg.pro : cfg.fast, system: i.system, prompt: i.prompt, json: i.json, maxOutputTokens: i.maxOutputTokens });
  await logUsage(i.supabase, i.userId, i.feature, r).catch(() => {});
  if (!r.ok) {
    if (r.reason === "quota") cooldown.set(60_000);
    return { ok: false, reason: r.reason };
  }
  return { ok: true, text: r.text, model: r.model };
}

export const hashOf = (v: unknown): string => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 32);

/**
 * A summary that is only regenerated when the data behind it changed. Same input hash returns the stored text with no
 * model call. A failed call returns null (and keeps the old text), so the caller shows its deterministic card.
 */
export async function cachedAi(i: { supabase: SupabaseClient; userId: string; key: string; input: unknown; make: () => Promise<AiResult> }): Promise<{ text: string; cached: boolean } | null> {
  const hash = hashOf(i.input);
  const { data } = await i.supabase.from("ai_cache").select("input_hash,output").eq("cache_key", i.key).maybeSingle<{ input_hash: string; output: string }>();
  if (data && data.input_hash === hash) return { text: data.output, cached: true };
  const r = await i.make();
  if (!r.ok) return null;
  await i.supabase.from("ai_cache").upsert({ user_id: i.userId, cache_key: i.key, input_hash: hash, output: r.text, updated_at: new Date().toISOString() }, { onConflict: "user_id,cache_key" });
  return { text: r.text, cached: false };
}
