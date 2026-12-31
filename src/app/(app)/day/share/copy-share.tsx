"use client";

import { useToast } from "@/components/toast";

const small = "rounded-lg bg-zinc-700 px-3 py-1.5 text-sm font-semibold text-zinc-100 active:opacity-80";

/** Copy the link, copy the text version, or open the phone's share sheet. */
export function CopyShare({ path, text, title }: { path: string; text: string; title: string }) {
  const { toast } = useToast();
  const link = () => `${window.location.origin}${path}`;
  const copy = async (value: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(msg);
    } catch {
      toast("Couldn't copy that. Try again.", "error");
    }
  };
  const share = async () => {
    const body = `${text}\n\n${link()}`;
    try {
      if (typeof navigator.share === "function") await navigator.share({ title, text: body });
      else await copy(body, "Copied. Paste it into a message.");
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) toast("Couldn't share that. Try again.", "error");
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={small} onClick={() => void share()}>Share</button>
      <button type="button" className={small} onClick={() => void copy(link(), "Link copied.")}>Copy link</button>
      <button type="button" className={small} onClick={() => void copy(`${text}\n\n${link()}`, "Text copied.")}>Copy text</button>
    </div>
  );
}
