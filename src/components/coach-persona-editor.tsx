"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveCoachPersona } from "@/app/(app)/coach/persona-actions";
import { COACH_AVATARS, DEFAULT_COACH_NAME, type CoachPersona } from "@/lib/coach-persona";
import { CoachAvatar } from "./coach-avatar";
import { btnPrimary, field } from "./ui";

/** Pick your coach's name and avatar. */
export function CoachPersonaEditor({ persona }: { persona: CoachPersona }) {
  const router = useRouter();
  const [name, setName] = useState(persona.name === DEFAULT_COACH_NAME ? "" : persona.name);
  const [avatar, setAvatar] = useState(persona.avatar);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const shown = name.trim() || DEFAULT_COACH_NAME;

  async function save() {
    setSaving(true);
    setNote(null);
    const res = await saveCoachPersona(name, avatar);
    setSaving(false);
    setNote(res.error ?? "Saved.");
    if (!res.error) router.refresh();
  }

  return (
    <details className="mt-4 rounded-2xl border border-zinc-800 p-3">
      <summary className="cursor-pointer text-sm font-medium text-zinc-300">Customize your coach</summary>
      <div className="mt-3 flex items-center gap-3">
        <CoachAvatar name={shown} avatar={avatar} size={48} />
        <label className="block flex-1 text-sm text-zinc-400">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder={DEFAULT_COACH_NAME} className={`${field} mt-1`} />
        </label>
      </div>
      <p className="mt-3 text-sm text-zinc-400">Avatar</p>
      <div role="radiogroup" aria-label="Coach avatar" className="mt-1 flex flex-wrap gap-2">
        {COACH_AVATARS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={avatar === a}
            aria-label={a === "initial" ? "First letter of the name" : `Avatar ${a}`}
            onClick={() => setAvatar(a)}
            className={`rounded-full p-1 ${avatar === a ? "ring-2 ring-emerald-400" : "ring-1 ring-zinc-800"}`}
          >
            <CoachAvatar name={shown} avatar={a} size={40} />
          </button>
        ))}
      </div>
      <button type="button" onClick={() => void save()} disabled={saving} className={`${btnPrimary} mt-4 w-full disabled:opacity-50`}>
        {saving ? "Saving..." : "Save"}
      </button>
      {note && <p role="status" className="mt-2 text-sm text-zinc-400">{note}</p>}
    </details>
  );
}
