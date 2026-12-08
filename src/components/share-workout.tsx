"use client";

import { Share2 } from "lucide-react";
import { useToast } from "./toast";
import { shareLinkFor } from "@/app/(app)/workouts/share-actions";

/**
 * Shares a session as text through the phone's share sheet (Messages, WhatsApp, Mail...). Where the device has no
 * share sheet it copies the text instead and says so. Cancelling the sheet is not an error.
 */
export function ShareWorkout({ title, text, label, className, workoutId }: { title: string; text: string; label?: string; className?: string; workoutId?: string }) {
  const { toast } = useToast();
  async function share() {
    // A private link that opens this one workout for anyone, signed in or not. Falls back to the app link if it can't be made.
    let link = window.location.origin;
    let viewable = false;
    if (workoutId) {
      try {
        const r = await shareLinkFor(workoutId);
        if (r.path) {
          link = `${window.location.origin}${r.path}`;
          viewable = true;
        }
      } catch {
        // keep the app link
      }
    }
    const body = `${text}\n\n${viewable ? "View the workout" : "Train with Swole"}: ${link}`;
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
