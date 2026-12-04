import Link from "next/link";
import { GuideBody } from "@/components/exercise-help";
import { GUIDES, type GuideCategory } from "@/lib/exercise-guide";

const ORDER: GuideCategory[] = ["Lower body", "Upper body", "Core", "HYROX stations", "Run, bike and conditioning"];

export const metadata = { title: "Exercise guide" };

export default async function GuidePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const term = (q ?? "").trim().toLowerCase().slice(0, 60);
  const shown = GUIDES.filter((g) => !term || g.name.toLowerCase().includes(term) || g.category.toLowerCase().includes(term) || g.summary.toLowerCase().includes(term));
  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <Link href="/workouts" className="text-sm text-zinc-400">
        &larr; Workouts
      </Link>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">Exercise guide</h1>
      <p className="mt-1 text-sm text-zinc-500">How to do each movement: the steps, what to keep in mind, common mistakes, an easier option and a video demo. You can also open it from any workout.</p>
      <form className="mt-4 flex gap-2" role="search">
        <input name="q" defaultValue={q ?? ""} placeholder="Search, like squat or sled" aria-label="Search the guide" className="w-full min-w-0 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-base outline-none placeholder:text-zinc-600 focus:border-emerald-500" />
        <button className="rounded-xl border border-zinc-700 px-4 text-zinc-200">Search</button>
      </form>
      {shown.length === 0 && <p className="mt-6 text-sm text-zinc-400">Nothing matches &ldquo;{q}&rdquo;. Try a shorter word, or clear the search.</p>}
      {ORDER.map((cat) => {
        const list = shown.filter((g) => g.category === cat);
        if (!list.length) return null;
        return (
          <section key={cat} className="mt-6">
            <h2 className="text-sm font-medium uppercase tracking-widest text-emerald-400">{cat}</h2>
            <ul className="mt-2 space-y-2">
              {list.map((g) => (
                <li key={g.id} className="rounded-xl border border-zinc-800 bg-zinc-900/40">
                  <details open={shown.length === 1}>
                    <summary className="cursor-pointer select-none px-3 py-3">
                      <span className="font-medium">{g.name}</span>
                      <span className="block text-xs text-zinc-500">{g.summary}</span>
                    </summary>
                    <div className="border-t border-zinc-800 px-3 py-3">
                      <GuideBody guide={g} name={g.name} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
