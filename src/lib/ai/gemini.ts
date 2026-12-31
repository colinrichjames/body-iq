/**
 * Gemini over plain REST, server side only. The key comes from the environment and never leaves this module:
 * not in a return value, not in an error message, not in a log. Numbers and safety stay in deterministic code;
 * this is for language and judgment calls. Every function here can fail, and every caller has a fallback.
 */

const BASE = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_FAST = "gemini-2.5-flash";
export const DEFAULT_PRO = "gemini-2.5-pro";

export type Tier = "fast" | "pro";
export type AiConfig = { key: string | null; fast: string; pro: string; dailyCap: number };

export function aiConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  const cap = Number(env.AI_DAILY_CALL_CAP);
  return { key: env.GEMINI_API_KEY?.trim() || null, fast: env.GEMINI_MODEL_FAST?.trim() || DEFAULT_FAST, pro: env.GEMINI_MODEL_PRO?.trim() || DEFAULT_PRO, dailyCap: Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : 150 };
}

export type FailReason = "missing_key" | "quota" | "key_rejected" | "model_not_found" | "blocked" | "error";
export type Usage = { inputTokens: number; outputTokens: number };
export type CallResult = { ok: true; text: string; usage: Usage; model: string; latencyMs: number } | { ok: false; reason: FailReason; status: number | null; model: string; latencyMs: number };

type Deps = { fetchImpl?: typeof fetch; sleep?: (ms: number) => Promise<void>; now?: () => number };
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const reasonFor = (status: number): FailReason => (status === 429 ? "quota" : status === 401 || status === 403 || status === 400 ? "key_rejected" : status === 404 ? "model_not_found" : "error");

export type CallInput = { key: string | null; model: string; system?: string; prompt: string; json?: boolean; maxOutputTokens?: number; temperature?: number; timeoutMs?: number; retries?: number };

/** One generateContent call. Retries only 429 and 5xx, at most twice, with backoff. Never throws. */
export async function callGemini(i: CallInput, d: Deps = {}): Promise<CallResult> {
  const f = d.fetchImpl ?? fetch;
  const sleep = d.sleep ?? wait;
  const now = d.now ?? Date.now;
  const t0 = now();
  const done = (r: Omit<Extract<CallResult, { ok: false }>, "model" | "latencyMs" | "ok">): CallResult => ({ ok: false, model: i.model, latencyMs: now() - t0, ...r });
  if (!i.key) return done({ reason: "missing_key", status: null });
  const body = {
    ...(i.system ? { systemInstruction: { parts: [{ text: i.system }] } } : {}),
    contents: [{ role: "user", parts: [{ text: i.prompt }] }],
    generationConfig: { temperature: i.temperature ?? 0.4, maxOutputTokens: i.maxOutputTokens ?? 800, ...(i.json ? { responseMimeType: "application/json" } : {}) },
  };
  const attempts = Math.min(2, Math.max(0, i.retries ?? 2)) + 1;
  let status: number | null = null;
  for (let n = 0; n < attempts; n++) {
    try {
      const res = await f(`${BASE}/models/${encodeURIComponent(i.model)}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": i.key }, body: JSON.stringify(body), signal: AbortSignal.timeout(i.timeoutMs ?? 20000) });
      status = res.status;
      if (res.ok) {
        const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string }; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } };
        const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
        if (!text) return done({ reason: j.promptFeedback?.blockReason ? "blocked" : "error", status });
        return { ok: true, text, usage: { inputTokens: j.usageMetadata?.promptTokenCount ?? 0, outputTokens: j.usageMetadata?.candidatesTokenCount ?? 0 }, model: i.model, latencyMs: now() - t0 };
      }
      if ((res.status === 429 || res.status >= 500) && n < attempts - 1) {
        await sleep(500 * 2 ** n);
        continue;
      }
      return done({ reason: reasonFor(res.status), status: res.status });
    } catch {
      if (n < attempts - 1) {
        await sleep(500 * 2 ** n);
        continue;
      }
      return done({ reason: "error", status });
    }
  }
  return done({ reason: "error", status });
}

export type KeyStatus = { state: "connected" | "missing" | "error"; detail: string; model: string };
const DETAIL: Record<FailReason, string> = {
  missing_key: "GEMINI_API_KEY is not set on the server.",
  key_rejected: "Google rejected the key. Check it is valid and has the Generative Language API enabled.",
  model_not_found: "The configured model name was not found.",
  quota: "The key is valid but over quota right now.",
  blocked: "The request was blocked.",
  error: "Couldn't reach Google. Try again.",
};

/** Checks the key and the fast model with a free metadata request (no tokens spent). */
export async function checkGemini(cfg: AiConfig, d: Deps = {}): Promise<KeyStatus> {
  if (!cfg.key) return { state: "missing", detail: DETAIL.missing_key, model: cfg.fast };
  const f = d.fetchImpl ?? fetch;
  try {
    const res = await f(`${BASE}/models/${encodeURIComponent(cfg.fast)}`, { headers: { "x-goog-api-key": cfg.key }, signal: AbortSignal.timeout(8000) });
    if (res.ok) return { state: "connected", detail: "Key accepted and the model exists.", model: cfg.fast };
    // A 429 on a metadata read still proves the key works.
    if (res.status === 429) return { state: "connected", detail: "Key accepted. Quota is tight right now.", model: cfg.fast };
    return { state: "error", detail: DETAIL[reasonFor(res.status)], model: cfg.fast };
  } catch {
    return { state: "error", detail: DETAIL.error, model: cfg.fast };
  }
}
