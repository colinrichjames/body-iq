import { demoUrl, findGuide, guidesIn, type Guide } from "@/lib/exercise-guide";

/** One movement's how-to: what it is, the steps, the cues, the common mistakes, an easier version, and a demo link. */
export function GuideBody({ guide, name }: { guide: Guide | null; name: string }) {
  if (!guide) {
    return (
      <div className="space-y-2 text-sm text-zinc-300">
        <p>I don&apos;t have a written guide for &ldquo;{name}&rdquo; yet. A video is the quickest way to see it done.</p>
        <DemoLink name={name} />
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm text-zinc-300">
      <p className="font-medium text-zinc-100">{guide.name}</p>
      <p>{guide.summary}</p>
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-emerald-400">How to do it</p>
        <ol className="mt-1 list-decimal space-y-1 pl-5">
          {guide.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </div>
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-emerald-400">Keep in mind</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {guide.cues.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-amber-400">Common mistakes</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {guide.mistakes.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>
      {guide.easier && (
        <p>
          <span className="font-medium text-zinc-100">Too hard or new to it? </span>
          {guide.easier}
        </p>
      )}
      <DemoLink name={guide.name} />
      <p className="text-xs text-zinc-500">Stop if you feel sharp pain. Start light and build up.</p>
    </div>
  );
}

function DemoLink({ name }: { name: string }) {
  return (
    <a href={demoUrl(name)} target="_blank" rel="noopener noreferrer" className="inline-block rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-emerald-400">
      Watch a demo (opens YouTube)
    </a>
  );
}

const summary = "cursor-pointer select-none text-xs text-emerald-400 marker:content-none";

/** A "How to" toggle for one exercise. Plain <details>, so it works in server pages, in the player, and offline. */
export function ExerciseHelp({ name }: { name: string }) {
  return (
    <details className="mt-1 rounded-lg" data-testid="exercise-help">
      <summary className={summary} aria-label={`How to do ${name}`}>
        How to do this
      </summary>
      <div className="mt-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
        <GuideBody guide={findGuide(name)} name={name} />
      </div>
    </details>
  );
}

/** For a block: its own guide (a run, a station) plus any HYROX stations named in its detail line. Nothing if none apply. */
export function BlockHelp({ name, detail }: { name: string; detail?: string }) {
  const own = findGuide(name);
  const guides = [...(own ? [own] : []), ...guidesIn(detail ?? "").filter((g) => g.id !== own?.id)];
  if (!guides.length) return null;
  return (
    <details className="mt-1 rounded-lg" data-testid="block-help">
      <summary className={summary} aria-label={`How to do ${name}`}>
        How to do {guides.length > 1 ? "these" : "this"}
      </summary>
      <div className="mt-2 space-y-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
        {guides.map((g) => (
          <GuideBody key={g.id} guide={g} name={g.name} />
        ))}
      </div>
    </details>
  );
}
