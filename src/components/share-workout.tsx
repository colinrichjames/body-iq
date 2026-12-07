"use client";

import { Share2 } from "lucide-react";
import { useToast } from "./toast";

/**
 * Shares a session as text through the phone's share sheet (Messages, WhatsApp, Mail...). Where the device has no
 * share sheet it copies the text instead and says so. Cancelling the sheet is not an error.
 */
export function ShareWorkout({ title, text, label, className }: { title: string; text: string; label?: string; className?: string }) {
  const { toast } = useToast();
  async function share() {
    const body = `${text}\n\nTrain with Swole: ${window.location.origin}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, text: body });
        return;
      }
      await navigator.clipboard.writeText(body);
      toast("Workout copied. Paste it into a message.");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(body);
        toast("Workout copied. Paste it into a message.");
      } catch {
        toast("Couldn't share that. Try again.", "error");
      }
    }
  }
  return (
    <button type="button" onClick={() => void share()} aria-label={`Share ${title}`} className={className ?? "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-zinc-200 active:opacity-80"}>
      <Share2 size={label ? 14 : 18} strokeWidth={1.75} aria-hidden="true" />
      {label && <span className="ml-1.5 font-medium">{label}</span>}
    </button>
  );
}
