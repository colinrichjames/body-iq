import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { fmtTime } from "@/lib/hyrox";
import { RACE_TYPES } from "@/lib/plan";
import type { Race } from "@/lib/types";
import { btnGhost, btnPrimary, card, field } from "@/components/ui";
import { DraftForm } from "@/components/draft-form";
import { Field } from "@/components/field";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteRace, updateRace } from "../../actions";

export default async function EditRacePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase } = await requireUser();
  const { data: race } = await supabase.from("races").select("*").eq("id", id).maybeSingle<Race>();
  if (!race) notFound();

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <Link href={`/races/${id}`} className="text-sm text-zinc-400">
        &larr; {race.name}
      </Link>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">Edit race</h1>
      {error && <p className="mt-4 rounded-xl border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-300">{error}</p>}

      <DraftForm action={updateRace} draftKey={`race-edit-${id}`} className={`${card} mt-5 space-y-3`}>
        <input type="hidden" name="id" value={id} />
        <Field label="Race name"><input name="name" required defaultValue={race.name} className={field} /></Field>
        <Field label="Race type">
          <select name="race_type" defaultValue={race.race_type} className={field}>
            {RACE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Race date"><input name="race_date" type="date" required defaultValue={race.race_date} className={field} /></Field>
        <Field label="Location (optional)"><input name="location" defaultValue={race.location ?? ""} className={field} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority">
            <select name="priority" defaultValue={race.priority} className={field}>
              <option value="A">A race</option>
              <option value="B">B race</option>
              <option value="C">C race</option>
            </select>
          </Field>
          <Field label="Goal time (optional)"><input name="goal_time" defaultValue={race.goal_time_sec ? fmtTime(race.goal_time_sec) : ""} placeholder="e.g. 1:20:00" className={field} /></Field>
        </div>
        <Field label="Other goals (optional)"><input name="goal" defaultValue={race.goal ?? ""} className={field} /></Field>

        <p className="text-xs text-zinc-500">If the date, type or priority changed, Swole shows you how your season plan would change before applying anything.</p>

        <button type="submit" className={`${btnPrimary} w-full`}>
          Save changes
        </button>
        <Link href={`/races/${id}`} className={`${btnGhost} block text-center`}>
          Cancel
        </Link>
      </DraftForm>
      <form action={deleteRace} className="mt-6 text-center">
        <input type="hidden" name="id" value={id} />
        <ConfirmButton message={`Delete ${race.name}? Its unfinished planned sessions are deleted too; completed workouts stay. You can undo right after.`} className="px-3 py-2 text-sm text-zinc-500 active:text-red-400">
          Delete race
        </ConfirmButton>
      </form>
    </main>
  );
}
