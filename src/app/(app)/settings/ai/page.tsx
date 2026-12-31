import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { btnPrimary, card } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { aiConfig, checkGemini } from "@/lib/ai/gemini";
import { FEATURE_SECTIONS } from "@/lib/ai/context";
import { daysAgoIso, summarizeUsage, type UsageRow } from "@/lib/ai/usage";
import { callsToday } from "@/lib/ai/run";
import { setAiEnabled } from "./actions";

const STATE_TEXT = { connected: "Connected", missing: "Missing", error: "Error" } as const;
const FEATURE_LABEL: Record<string, string> = { chat: "Swole Mate chat", daily_card: "Daily card", weekly_review: "Weekly review", plan_review: "Plan review", status: "Status check" };

/** Is the AI wired up, what has it cost, and what does it get to see. The key is never shown. */
export default async function AiSettingsPage() {
  const { supabase, userId } = await requireUser();
  const cfg = aiConfig();
  const since = daysAgoIso(30);
  const [status, profile, usage, today] = await Promise.all([
    checkGemini(cfg),
    supabase.from("profiles").select("ai_enabled").eq("id", userId).maybeSingle<{ ai_enabled: boolean | null }>(),
    supabase.from("ai_usage").select("feature,model,ok,input_tokens,output_tokens").gte("created_at", since).limit(5000).returns<UsageRow[]>(),
    callsToday(supabase, userId),
  ]);
  const on = profile.data?.ai_enabled !== false;
  const lines = summarizeUsage(usage.data ?? []);

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <Link href="/settings" className="text-sm text-zinc-400">&larr; Settings</Link>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">AI status</h1>

      <section className={`${card} mt-5`} aria-label="Gemini status">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Gemini</p>
        <p className="mt-1 text-[22px] font-bold">{STATE_TEXT[status.state]}</p>
        <p className="text-sm text-zinc-400">{status.detail}</p>
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-zinc-500">Chat and daily cards</dt><dd className="num">{cfg.fast}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-zinc-500">Weekly review</dt><dd className="num">{cfg.pro}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-zinc-500">Calls today</dt><dd className="num">{today} of {cfg.dailyCap}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-zinc-500">The key and model names are set in Vercel (GEMINI_API_KEY, GEMINI_MODEL_FAST, GEMINI_MODEL_PRO). The key is read on the server and never shown here.</p>
      </section>

      <form action={setAiEnabled} className={`${card} mt-4 space-y-3`}>
        <h2 className="font-medium">AI features</h2>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="ai_enabled" defaultChecked={on} /> Let Swole use AI for chat, daily cards and the weekly review
        </label>
        <p className="text-xs text-zinc-500">Off, or if the key is missing or over quota, Swole falls back to its normal cards. Nothing stops working. Numbers (calories, readiness, load, grocery quantities) are always calculated by the app, never by the model.</p>
        <SubmitButton className={`${btnPrimary} w-full`}>Save</SubmitButton>
      </form>

      <section className={`${card} mt-4`} aria-label="What it sees">
        <h2 className="font-medium">What gets sent</h2>
        <p className="mt-1 text-sm text-zinc-400">Only the data a feature needs, only when you use it.</p>
        <ul className="mt-2 space-y-1 text-sm">
          {Object.entries(FEATURE_SECTIONS).map(([f, s]) => (
            <li key={f}><span className="font-semibold">{FEATURE_LABEL[f]}:</span> <span className="text-zinc-400">{s.join(", ")}</span></li>
          ))}
        </ul>
      </section>

      <section className="mt-6" aria-label="Usage">
        <h2 className="text-[22px] font-bold">Usage, last 30 days</h2>
        {lines.length === 0 ? (
          <p className="mt-2 text-zinc-400">No AI calls yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-zinc-800 border-y border-zinc-800">
            {lines.map((l) => (
              <li key={`${l.feature}${l.model}`} className="py-3">
                <p className="font-semibold">{FEATURE_LABEL[l.feature] ?? l.feature} <span className="font-normal text-zinc-400">· {l.model}</span></p>
                <p className="num text-sm text-zinc-400">{l.calls} calls{l.failed ? `, ${l.failed} failed` : ""} · {l.input.toLocaleString("en-US")} tokens in, {l.output.toLocaleString("en-US")} out</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
